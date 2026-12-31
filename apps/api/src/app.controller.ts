import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  describe() {
    return 'Multi-Agent Onboarding Case Reviewer API';
  }
}
