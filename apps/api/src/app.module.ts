import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { AgentService } from './agent.service';

@Module({
  imports: [],
  controllers: [AppController, SettingsController],
  providers: [AppService, SettingsService, AgentService]
})
export class AppModule {}
