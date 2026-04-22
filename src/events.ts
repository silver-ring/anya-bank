import { EventEmitter } from 'node:events';

export type TransactionCreatedEvent = {
  type: 'TransactionCreated';
  transaction_id: number;
  account_id: number;
  kind: 'CREDIT' | 'DEBIT';
  amount_minor: number;
  currency: string;
  transfer_id: number | null;
  occurred_at: string;
};

export type TransferCreatedEvent = {
  type: 'TransferCreated';
  transfer_id: number;
  from_account_id: number;
  to_account_id: number;
  amount_minor: number;
  currency: string;
  debit_transaction_id: number;
  credit_transaction_id: number;
  occurred_at: string;
};

export type DomainEvent = TransactionCreatedEvent | TransferCreatedEvent;
export type DomainEventType = DomainEvent['type'];

type Handler<T extends DomainEvent> = (event: T) => void;

export class EventBus {
  private readonly emitter = new EventEmitter();

  on<T extends DomainEventType>(
    type: T,
    handler: Handler<Extract<DomainEvent, { type: T }>>,
  ): void {
    this.emitter.on(type, handler as (event: DomainEvent) => void);
  }

  publish(event: DomainEvent): void {
    this.emitter.emit(event.type, event);
  }

  removeAll(): void {
    this.emitter.removeAllListeners();
  }
}

export function attachConsoleSubscriber(bus: EventBus): void {
  const log = (event: DomainEvent): void => {
    // eslint-disable-next-line no-console
    console.log(`[event] ${event.type} ${JSON.stringify(event)}`);
  };
  bus.on('TransactionCreated', log);
  bus.on('TransferCreated', log);
}
