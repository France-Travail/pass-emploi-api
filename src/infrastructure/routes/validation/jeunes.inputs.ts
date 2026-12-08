import { IsNotEmpty, IsString } from 'class-validator'

export class ConfigurationApplicationPayload {
  @IsString()
  @IsNotEmpty()
  registration_token: string
}
