import { IsOptional, IsUUID } from 'class-validator';

/** The platform admin giving a shop to a team and the member who signed it (the only way it can change after sign-up). */
export class AssignShopDto {
  @IsUUID()
  teamId!: string;

  @IsUUID()
  agentId!: string;
}

/** Who self sign-ups are credited to; null = nobody. */
export class SetSelfSignupsDto {
  @IsOptional()
  @IsUUID()
  agentId!: string | null;
}
