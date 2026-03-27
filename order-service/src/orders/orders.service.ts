import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { v4 as uuidv4 } from 'uuid';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { CreateOrderDto } from './dto/create-order.dto';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @Inject('KAFKA_SERVICE')
    private readonly kafkaClient: ClientKafka,
    private readonly dataSource: DataSource,
  ) { }

  async createOrder(createOrderDto: CreateOrderDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    this.logger.log(`Starting transaction for new order. User: ${createOrderDto.userId}`, 'OrdersService');

    try {
      const order = new Order();
      order.userId = createOrderDto.userId;
      order.status = OrderStatus.PENDING;
      order.totalAmount = createOrderDto.items.reduce(
        (acc, item) => acc + item.price * item.quantity,
        0,
      );

      const savedOrder = await queryRunner.manager.save(order);

      const orderItems = createOrderDto.items.map((itemDto) => {
        const item = new OrderItem();
        item.order = savedOrder;
        item.productId = itemDto.productId;
        item.quantity = itemDto.quantity;
        item.price = itemDto.price;
        return item;
      });

      await queryRunner.manager.save(orderItems);

      await queryRunner.commitTransaction();
      this.logger.log(`Order ${savedOrder.id} saved successfully with ${orderItems.length} items.`, 'OrdersService');

      const correlationId = uuidv4();
      const eventPayload = {
        orderId: savedOrder.id,
        userId: savedOrder.userId,
        totalAmount: savedOrder.totalAmount,
        items: createOrderDto.items,
        correlationId,
        timestamp: new Date().toISOString(),
      };

      this.kafkaClient.emit('order_created', eventPayload);
      this.logger.log(`Event emitted: order_created. CorrelationId: ${correlationId}`, 'OrdersService');

      return {
        ...savedOrder,
        correlationId,
      };
    } catch (err) {
      this.logger.error(`Failed to create order. Rolling back. Error: ${err.message}`, err.stack, 'OrdersService');
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async handlePaymentSuccess(payload: any) {
    const { orderId } = payload;
    this.logger.log(`Received payment_success for order: ${orderId}`, 'OrdersService');

    const order = await this.orderRepository.findOne({ where: { id: orderId } });

    if (order && order.status === OrderStatus.PENDING) {
      order.status = OrderStatus.PAID;
      await this.orderRepository.save(order);
      this.logger.log(`Order ${orderId} transitioned: PENDING -> PAID`, 'OrdersService');
    } else if (order) {
      this.logger.warn(`Idempotency: Order ${orderId} already in status ${order.status}. Skipping update.`, 'OrdersService');
    }
  }

  async handlePaymentFailed(payload: any) {
    const { orderId } = payload;
    this.logger.log(`Received payment_failed for order: ${orderId}`, 'OrdersService');

    const order = await this.orderRepository.findOne({ where: { id: orderId } });

    if (order && order.status === OrderStatus.PENDING) {
      order.status = OrderStatus.CANCELLED;
      await this.orderRepository.save(order);
      this.logger.log(`Order ${orderId} transitioned: PENDING -> CANCELLED (Reason: Payment Failed)`, 'OrdersService');
    } else if (order) {
      this.logger.warn(`Idempotency: Order ${orderId} already in status ${order.status}. Skipping update.`, 'OrdersService');
    }
  }

  async handleInventoryFailed(payload: any) {
    const { orderId } = payload;
    this.logger.log(`Received inventory_failed for order: ${orderId}`, 'OrdersService');

    const order = await this.orderRepository.findOne({ where: { id: orderId } });

    if (order && order.status === OrderStatus.PENDING) {
      order.status = OrderStatus.CANCELLED;
      await this.orderRepository.save(order);
      this.logger.log(`Order ${orderId} transitioned: PENDING -> CANCELLED (Reason: Inventory Failed)`, 'OrdersService');
    } else if (order) {
      this.logger.warn(`Idempotency: Order ${orderId} already in status ${order.status}. Skipping update.`, 'OrdersService');
    }
  }

  async cancelOrder(id: string) {
    this.logger.log(`Attempting to cancel order: ${id}`, 'OrdersService');
    const order = await this.orderRepository.findOne({ where: { id } });

    if (!order) {
      this.logger.error(`Order ${id} not found`, 'OrdersService');
      throw new Error('Order not found');
    }

    if (order.status === OrderStatus.CANCELLED) {
      this.logger.warn(`Order ${id} is already CANCELLED`, 'OrdersService');
      return order;
    }

    const previousStatus = order.status;
    order.status = OrderStatus.CANCELLED;
    const updatedOrder = await this.orderRepository.save(order);

    this.logger.log(`Order ${id} transitioned: ${previousStatus} -> CANCELLED`, 'OrdersService');

    const correlationId = uuidv4();
    const eventPayload = {
      orderId: updatedOrder.id,
      userId: updatedOrder.userId,
      correlationId,
      timestamp: new Date().toISOString(),
    };

    this.kafkaClient.emit('order_cancelled', eventPayload);
    this.logger.log(`Event emitted: order_cancelled for order ${id}`, 'OrdersService');

    return updatedOrder;
  }
}
