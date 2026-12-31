import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import { NewCaseSchema } from '@ocr/contracts';
import { validate } from '../common/validate.js';
import { CasesService } from './cases.service.js';

@Controller('cases')
export class CasesController {
  constructor(@Inject(CasesService) private readonly cases: CasesService) {}

  @Get()
  list() {
    return this.cases.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.cases.get(id);
  }

  @Post()
  create(@Body() body: unknown) {
    return this.cases.create(validate(NewCaseSchema, body));
  }
}
