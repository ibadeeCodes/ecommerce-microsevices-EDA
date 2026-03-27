import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { InventoryReservation } from './entities/inventory-reservation.entity';
import { InventoryService } from './inventory.service';
import { KafkaModule } from './kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, InventoryReservation]),
    KafkaModule,
  ],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
