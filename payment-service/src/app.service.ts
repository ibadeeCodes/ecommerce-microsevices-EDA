import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from './entities/payment.entity';
import { OrderCreatedDto } from './dtos/order-created.dto';
import { RefundPaymentDto } from './dtos/refund-payment.dto';
import { OrderCancelledDto } from './dtos/order-cancelled.dto';
import { ClientKafka } from '@nestjs/microservices';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) { }

  async processOrderCreated(data: OrderCreatedDto) {
    this.logger.log(`Processing order_created event for order: ${data.orderId}`);

    // Idempotency check: Check if payment already exists
    const existingPayment = await this.paymentRepository.findOne({ where: { orderId: data.orderId } });
    if (existingPayment) {
      this.logger.warn(`Payment for order ${data.orderId} already exists. Skipping.`);
      return;
    }

    // Create PENDING payment record
    const payment = this.paymentRepository.create({
      orderId: data.orderId,
      amount: data.totalAmount,
      status: 'PENDING',
    });
    await this.paymentRepository.save(payment);

    // Simulate payment processing delay
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Simulate failure scenarios randomly (30% failure rate)
    // const isSuccess = Math.random() > 0.3;
    const isSuccess = true

    if (isSuccess) {
      payment.status = 'SUCCESS';
      payment.transactionId = `TXN-${Math.random().toString(36).substring(7).toUpperCase()}`;
      await this.paymentRepository.save(payment);

      this.logger.log(`Payment SUCCESS for order: ${data.orderId}`);
      this.kafkaClient.emit('payment_success', {
        orderId: data.orderId,
        amount: data.totalAmount,
        items: data.items,
        correlationId: data.correlationId,
        timestamp: new Date().toISOString(),
      });
    } else {
      payment.status = 'FAILED';
      await this.paymentRepository.save(payment);

      this.logger.error(`Payment FAILED for order: ${data.orderId}`);
      this.kafkaClient.emit('payment_failed', {
        orderId: data.orderId,
        amount: data.totalAmount,
        correlationId: data.correlationId,
        timestamp: new Date().toISOString(),
      });
    }
  }

  async processRefundPayment(data: RefundPaymentDto) {
    this.logger.log(`Processing refund_payment event for order: ${data.orderId}`);

    const payment = await this.paymentRepository.findOne({ where: { orderId: data.orderId } });
    if (!payment) {
      this.logger.error(`Payment for order ${data.orderId} not found for refund.`);
      return;
    }

    if (payment.status === 'REFUNDED') {
      this.logger.warn(`Payment for order ${data.orderId} is already refunded.`);
      return;
    }

    payment.status = 'REFUNDED';
    await this.paymentRepository.save(payment);

    this.logger.log(`Payment REFUNDED for order: ${data.orderId}`);
    this.kafkaClient.emit('payment_refunded', {
      orderId: data.orderId,
      correlationId: data.correlationId,
      timestamp: new Date().toISOString(),
    });
  }

  async processOrderCancelled(data: OrderCancelledDto) {
    this.logger.log(`Handling order_cancelled event for order: ${data.orderId}`);

    const payment = await this.paymentRepository.findOne({ where: { orderId: data.orderId } });

    if (payment && payment.status === 'SUCCESS') {
      this.logger.log(`Payment was SUCCESSful, triggering refund for order: ${data.orderId}`);
      this.kafkaClient.emit('refund_payment', {
        orderId: data.orderId,
        correlationId: data.correlationId,
        timestamp: new Date().toISOString(),
      });
    } else {
      this.logger.log(`Payment was not SUCCESSful (status: ${payment?.status ?? 'NOT_FOUND'}), no refund needed for order: ${data.orderId}`);
    }
  }

  getHello(): string {
    return 'Payment Service is running!';
  }
}
