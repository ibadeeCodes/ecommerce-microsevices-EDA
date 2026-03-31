import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: 'KAFKA_SERVICE',
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'order',
            brokers: [process.env.KAFKA_BROKER || 'kafka:29092'],
          },
          consumer: {
            groupId: 'order-consumer',
          },
          retry: {
            retries: 10,
          }
        },
      },
    ]),
  ],
  exports: [ClientsModule],
})
export class KafkaModule { }
