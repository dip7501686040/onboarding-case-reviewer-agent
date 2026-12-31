import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { env } from './config/env.js';

const app = await NestFactory.create(AppModule);
app.enableShutdownHooks(); // lets services close their database pools
await app.listen(env.apiPort, '127.0.0.1');
