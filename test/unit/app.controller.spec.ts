/// <reference types="jest" />

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AppController } from '../../src/app.controller';
import { AppService } from '../../src/app.service';

describe('AppController (Unit)', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'nodeEnv') return 'test';
              return null;
            }),
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return app info with documentation and environment', () => {
      const info = appController.getInfo();
      expect(info).toHaveProperty('name');
      expect(info).toHaveProperty('version', '1.0.0');
      expect(info).toHaveProperty('documentation');
    });
  });
});
