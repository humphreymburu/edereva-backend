import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { PlatformUser } from '../database/entities/platform.entities';

export const CurrentPlatformUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): PlatformUser | undefined => {
    return GqlExecutionContext.create(context).getContext().req?.platformUser;
  },
);
