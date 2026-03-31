import { Controller, Post, Body, ValidationPipe, UsePipes, Logger, Patch, Param } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  private readonly logger = new Logger(OrdersController.name);

  constructor(private readonly ordersService: OrdersService) { }

  @Post()
  @ApiOperation({ summary: 'Create a new order' })
  @ApiResponse({ status: 201, description: 'The order has been successfully created.' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @UsePipes(new ValidationPipe())
  async create(@Body() createOrderDto: CreateOrderDto) {
    this.logger.log(`Received order creation request for user: ${createOrderDto.userId}`, 'OrdersController');
    return this.ordersService.createOrder(createOrderDto);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel an order' })
  @ApiParam({ name: 'id', description: 'The ID of the order to cancel' })
  @ApiResponse({ status: 200, description: 'Order cancelled successfully' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async cancel(@Param('id') id: string) {
    this.logger.log(`Received cancel request for order: ${id}`, 'OrdersController');
    return this.ordersService.cancelOrder(id);
  }

  @EventPattern('payment_success')
  async handlePaymentSuccess(@Payload() data: any) {
    try {
      this.logger.log(`Received Kafka event: payment_success`, 'OrdersController');
      await this.ordersService.handlePaymentSuccess(data);
    } catch (err) {
      console.error('Error processing event', err);
    }

  }

  @EventPattern('payment_failed')
  async handlePaymentFailed(@Payload() data: any) {
    try {
      this.logger.log(`Received Kafka event: payment_failed`, 'OrdersController');
      await this.ordersService.handlePaymentFailed(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('inventory_failed')
  async handleInventoryFailed(@Payload() data: any) {
    try {
      this.logger.log(`Received Kafka event: inventory_failed`, 'OrdersController');
      await this.ordersService.handleInventoryFailed(data);
    } catch (err) {
      console.error('Error processing event', err);
    }
  }

  @EventPattern('inventory_reserved')
  async handleInventoryReserved() {
    this.logger.log(`Received Kafka event: inventory_reserved`, 'OrdersController');
    console.log('inventory reserved');
  }
}
