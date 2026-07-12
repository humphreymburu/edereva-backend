import { SetMetadata } from '@nestjs/common';

export const IS_PLATFORM_PUBLIC_KEY = 'isPlatformPublic';
export const PlatformPublic = () => SetMetadata(IS_PLATFORM_PUBLIC_KEY, true);
