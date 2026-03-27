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
    await this.appService.processOrderCreated(data);
  }

  @EventPattern('refund_payment')
  async handleRefundPayment(@Payload() data: any) {
    await this.appService.processRefundPayment(data);
  }

  @EventPattern('order_cancelled')
  async handleOrderCancelled(@Payload() data: any) {
    await this.appService.processOrderCancelled(data);
  }
}
