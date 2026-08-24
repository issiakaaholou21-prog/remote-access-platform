import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn } from 'typeorm';
import { User } from '../auth/user.entity';

@Entity('devices')
export class Device {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Identifiant lisible/court affiché à l'utilisateur (ex: 123 456 789)
  @Column({ unique: true })
  publicId: string;

  @Column({ nullable: true })
  name: string;

  @ManyToOne(() => User, (user) => user.devices, { onDelete: 'CASCADE' })
  owner: User;

  @Column({ default: false })
  revoked: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
