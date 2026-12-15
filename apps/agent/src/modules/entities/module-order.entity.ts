import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from '@my-nestjs-kit/sqlite';

/** Місце модуля в бічному меню. `position` росте кроком 10, щоб перетягування могло вставити між рядками. */
@Entity('module_order')
export class ModuleOrderEntity {
  @PrimaryColumn({ type: 'text' }) moduleId!: string;
  @Column({ type: 'integer' }) position!: number;
  @CreateDateColumn() createdAt!: string;
  @UpdateDateColumn() updatedAt!: string | null;
}
