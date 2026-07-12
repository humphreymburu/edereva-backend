import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Organization } from './identity.entities';
import { Student } from './people.entities';

// Password-reset tokens for the student portal (R47/R69): 5-digit numeric
// code, single-use, emailed to the student. Only the hash is stored.
@Entity('portal_reset_tokens')
@Index(['organizationId', 'id'])
@Index(['organizationId', 'studentId', 'createdAt'])
@Index(['studentId', 'createdAt'])
export class PortalResetToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column('uuid')
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student: Student;

  @Column('text')
  tokenHash: string;

  @Column('boolean', { default: false })
  used: boolean;

  @Column('timestamptz')
  expiresAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
