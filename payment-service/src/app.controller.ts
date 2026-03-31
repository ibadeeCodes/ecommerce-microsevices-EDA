import { Controller, Get, Inject, OnModuleInit } from '@nestjs/common';
import { AppService } from './app.service';
import { ClientKafka, EventPattern, Payload } from '@nestjs/microservices';

@Controller()
export class AppController implements OnModuleInit {
  constructor(
    private readonly appService: AppService,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) { }

  async onModuleInit() { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @EventPattern('order_created')
  async handleOrderCreated(@Payload() data: any) {
    try {
      await this.appService.processOrderCreated(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('refund_payment')
  async handleRefundPayment(@Payload() data: any) {
    try {
      await this.appService.processRefundPayment(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('order_cancelled')
  async handleOrderCancelled(@Payload() data: any) {
    try {
      await this.appService.processOrderCancelled(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }
}
