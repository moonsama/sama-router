import { Global, Module } from '@nestjs/common';
import { AwsKmsService } from './aws-kms.service';

@Global()
@Module({
    imports: [],
    providers: [AwsKmsService],
    exports: [AwsKmsService],
})
export class AwsKmsModule { }
