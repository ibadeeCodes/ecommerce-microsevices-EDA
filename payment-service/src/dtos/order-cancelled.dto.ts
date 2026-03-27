import { IsString, IsNotEmpty } from 'class-validator';

export class OrderCancelledDto {
  @IsString()
  @IsNotEmpty()
  orderId: string;

  @IsString()
  @IsNotEmpty()
  correlationId: string;

  @IsString()
  @IsNotEmpty()
  timestamp: string;
}
