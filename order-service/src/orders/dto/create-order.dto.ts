import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsNotEmpty, IsNumber, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class OrderItemDto {
  @ApiProperty({ description: 'The product ID', example: 'PROD-123' })
  @IsString()
  @IsNotEmpty()
  productId: string;

  @ApiProperty({ description: 'The quantity of the product', example: 2 })
  @IsNumber()
  quantity: number;

  @ApiProperty({ description: 'The price per unit', example: 19.99 })
  @IsNumber()
  price: number;
}

export class CreateOrderDto {
  @ApiProperty({ description: 'The ID of the user creating the order', example: 'USER-789' })
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({ description: 'The list of items in the order', type: [OrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}
