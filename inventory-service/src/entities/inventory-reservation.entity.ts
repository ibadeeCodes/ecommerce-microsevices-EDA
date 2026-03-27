import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

export enum ReservationStatus {
  RESERVED = 'RESERVED',
  FAILED = 'FAILED',
  RELEASED = 'RELEASED',
}

@Entity('inventory_reservations')
export class InventoryReservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  orderId: string;

  @Column()
  productId: string;

  @Column('int')
  quantity: number;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    default: ReservationStatus.RESERVED,
  })
  status: ReservationStatus;
}
