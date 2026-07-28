import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  NotFoundException,
} from '@nestjs/common';
import { SessionService } from './session.service';
import { Session } from '../entities/session.entity';

@Controller('sessions')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  create(): Promise<Session> {
    return this.sessionService.create();
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<Session> {
    const session = await this.sessionService.findOne(id);
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }
}
