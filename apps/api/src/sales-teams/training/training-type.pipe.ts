import { BadRequestException, PipeTransform } from '@nestjs/common';
import { TRAINING_TYPES } from './training-kits';
import { PRACTICE_SCHOOL_TYPE } from './practice-school';

const ALLOWED = [...TRAINING_TYPES, PRACTICE_SCHOOL_TYPE];

export class TrainingTypePipe implements PipeTransform<string, string> {
  transform(value: string) {
    const type = String(value ?? '').toUpperCase();
    if (!ALLOWED.includes(type)) throw new BadRequestException(`Business type must be one of ${ALLOWED.join(', ')}`);
    return type;
  }
}
