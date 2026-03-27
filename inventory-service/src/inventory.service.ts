import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Product } from './entities/product.entity';
import { InventoryReservation, ReservationStatus } from './entities/inventory-reservation.entity';
import { ClientKafka } from '@nestjs/microservices';
import { PaymentSuccessDto } from './dto/payment-success.dto';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(InventoryReservation)
    private reservationRepository: Repository<InventoryReservation>,
    private dataSource: DataSource,
    @Inject('KAFKA_SERVICE') private kafkaClient: ClientKafka,
  ) {}

  async handlePaymentSuccess(payload: PaymentSuccessDto) {
    const { orderId, items, correlationId } = payload;

    this.logger.log(`Processing payment_success for Order: ${orderId}, CorrelationId: ${correlationId}`);

    // Idempotency check: Check if reservation already exists for this orderId
    const existingReservation = await this.reservationRepository.findOne({ where: { orderId } });
    if (existingReservation) {
      this.logger.warn(`Order ${orderId} already processed for inventory reservation. Skipping.`);
      return;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const reservations: InventoryReservation[] = [];

      for (const item of items) {
        const product = await queryRunner.manager.findOne(Product, {
          where: { id: item.productId },
          lock: { mode: 'pessimistic_write' }, // Prevent race conditions on stock deduction
        });

        if (!product || product.stock < item.quantity) {
          const reason = !product ? `Product ${item.productId} not found` : `Insufficient stock for product ${item.productId}`;
          this.logger.error(`Inventory reservation failed for Order ${orderId}: ${reason}`);

          // Create a failed reservation record for tracking
          const failedRes = this.reservationRepository.create({
            orderId,
            productId: item.productId,
            quantity: item.quantity,
            status: ReservationStatus.FAILED,
          });
          await queryRunner.manager.save(failedRes);

          await queryRunner.rollbackTransaction();

          // Emit inventory_failed
          this.emitEvent('inventory_failed', {
            orderId,
            reason,
            correlationId,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        // Deduct stock
        const oldStock = product.stock;
        product.stock -= item.quantity;
        await queryRunner.manager.save(product);
        this.logger.log(`Deducted stock for ${item.productId}: ${oldStock} -> ${product.stock}`);

        // Track reservation
        const reservation = this.reservationRepository.create({
          orderId,
          productId: item.productId,
          quantity: item.quantity,
          status: ReservationStatus.RESERVED,
        });
        reservations.push(reservation);
      }

      // Save all reservations
      await queryRunner.manager.save(reservations);

      await queryRunner.commitTransaction();

      this.logger.log(`Successfully reserved inventory for Order: ${orderId}`);

      // Emit inventory_reserved
      this.emitEvent('inventory_reserved', {
        orderId,
        correlationId,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Error during inventory reservation for Order ${orderId}: ${error.message}`);
      await queryRunner.rollbackTransaction();
      
      this.emitEvent('inventory_failed', {
        orderId,
        reason: 'Internal Server Error during reservation',
        correlationId,
        timestamp: new Date().toISOString(),
      });
    } finally {
      await queryRunner.release();
    }
  }

  async handleOrderCancelled(payload: any) {
    const { orderId, correlationId } = payload;
    this.logger.log(`Handling order_cancelled for Order: ${orderId}`);

    const reservations = await this.reservationRepository.find({
      where: { orderId, status: ReservationStatus.RESERVED },
    });

    if (reservations.length > 0) {
      this.logger.log(`Found active reservations for Order ${orderId}. Emitting inventory_release.`);
      this.emitEvent('inventory_release', {
        orderId,
        correlationId,
        timestamp: new Date().toISOString(),
      });
    } else {
      this.logger.log(`No active reservations to release for Order ${orderId}.`);
    }
  }

  async handleInventoryRelease(payload: any) {
    const { orderId, correlationId } = payload;
    this.logger.log(`Handling inventory_release for Order: ${orderId}`);

    const reservations = await this.reservationRepository.find({
      where: { orderId, status: ReservationStatus.RESERVED },
    });

    if (reservations.length === 0) {
      this.logger.warn(`No active reservations found for Order ${orderId} to release.`);
      return;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const res of reservations) {
        const product = await queryRunner.manager.findOne(Product, {
          where: { id: res.productId },
          lock: { mode: 'pessimistic_write' },
        });

        if (product) {
          const oldStock = product.stock;
          product.stock += res.quantity;
          await queryRunner.manager.save(product);
          this.logger.log(`Released stock for ${res.productId}: ${oldStock} -> ${product.stock}`);
        }

        res.status = ReservationStatus.RELEASED;
        await queryRunner.manager.save(res);
      }

      await queryRunner.commitTransaction();
      this.logger.log(`Successfully released inventory (RELEASED) for Order: ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to release inventory for Order ${orderId}: ${error.message}`);
      await queryRunner.rollbackTransaction();
    } finally {
      await queryRunner.release();
    }
  }

  private emitEvent(pattern: string, payload: any) {
    this.logger.log(`Emitting event: ${pattern} with correlationId: ${payload.correlationId}`);
    this.kafkaClient.emit(pattern, payload);
  }
}
