import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth';
import { BudgetService } from './budget.service';
import { ListsService } from './lists.service';
import {
  AchievementsController,
  AllocationsController,
  AppController,
  ItemsController,
  MonthsController,
  ShoppingController,
  TemplateController,
} from './controllers';

@Module({
  controllers: [
    AppController,
    MonthsController,
    ItemsController,
    AllocationsController,
    TemplateController,
    ShoppingController,
    AchievementsController,
  ],
  providers: [BudgetService, ListsService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
