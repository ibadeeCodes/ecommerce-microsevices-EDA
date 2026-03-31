import { Controller, Get, Inject, Logger } from '@nestjs/common';
import { AppService } from './app.service';
import { ClientKafka, EventPattern, Payload } from '@nestjs/microservices';
import { InventoryService } from './inventory.service';
import { PaymentSuccessDto } from './dto/payment-success.dto';

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly appService: AppService,
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
    private readonly inventoryService: InventoryService,
  ) { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @EventPattern('payment_success')
  async handlePaymentSuccess(@Payload() data: PaymentSuccessDto) {
    try {
      this.logger.log(`Received payment_success event: ${JSON.stringify(data)}`);
      await this.inventoryService.handlePaymentSuccess(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('order_cancelled')
  async handleOrderCancelled(@Payload() data: any) {
    try {
      this.logger.log(`Received order_cancelled event: ${JSON.stringify(data)}`);
      await this.inventoryService.handleOrderCancelled(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('inventory_release')
  async handleInventoryRelease(@Payload() data: any) {
    try {
      this.logger.log(`Received inventory_release event: ${JSON.stringify(data)}`);
      await this.inventoryService.handleInventoryRelease(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }
}
