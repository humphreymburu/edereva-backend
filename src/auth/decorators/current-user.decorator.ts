import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { StaffUser } from '../../database/entities/identity.entities';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): StaffUser | undefined => {
    return GqlExecutionContext.create(context).getContext().req?.user;
  },
);
