import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Observable } from 'rxjs';
import { OrgContextService } from './org-context.service';

function requestFromContext(context: ExecutionContext) {
  if (context.getType<'http' | 'graphql'>() === 'http') {
    return context.switchToHttp().getRequest();
  }
  return GqlExecutionContext.create(context).getContext().req;
}

@Injectable()
export class OrgContextInterceptor implements NestInterceptor {
  constructor(private readonly orgContext: OrgContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = requestFromContext(context);
    const organizationId =
      request?.user?.organizationId ??
      request?.portalOrganizationId ??
      request?.payerOrganizationId;

    if (!organizationId) return next.handle();

    return new Observable((subscriber) =>
      this.orgContext.runWithOrganization(organizationId, () => {
        const subscription = next.handle().subscribe(subscriber);
        return () => subscription.unsubscribe();
      }),
    );
  }
}
