import { KMSClient } from '@aws-sdk/client-kms';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { verifyMessage, Wallet } from 'ethers';
import { AwsKmsSigner } from './AwsKmsSigner';



@Injectable()
export class AwsKmsService implements OnModuleInit {
    private readonly logger = new Logger(AwsKmsService.name);
    private kmsClient: KMSClient;
    private signer: AwsKmsSigner | Wallet;

    /**
     * AwsKmsService Initialization Modes
     * 
     * The service supports three modes for obtaining a cryptographic signing key:
     * 
     * 1. Private Key Override Mode
     * - Uses `EVM_PRIVATE_KEY_OVERRIDE` environment variable to create local Ethereum wallet
     * - Takes precedence over AWS KMS configuration
     * - Ideal for development/testing environments
     * 
     * 2. AWS KMS with Explicit Credentials
     * Required configuration:
     * - `AWS_ACCESS_KEY_ID`
     * - `AWS_SECRET_ACCESS_KEY`
     * - `AWS_KMS_KEY_ID`
     * - `AWS_DEFAULT_REGION`
     * 
     * 3. AWS KMS with EC2 IAM Role
     * Required configuration:
     * - `AWS_KMS_KEY_ID`
     * - IAM role attached to AWS resource (EC2, ECS, Lambda)
     * 
     * Uses temporary credentials from instance metadata service.
     * 
     * Initialization Priority
     * 1. If `EVM_PRIVATE_KEY_OVERRIDE` exists: Use local private key (ignores AWS config)
     * 2. Otherwise, check for `AWS_KMS_KEY_ID`:
     *    - With explicit credentials: Use AWS KMS with provided credentials (requires region)
     *    - Without explicit credentials: Use IAM role-based authentication
     */
    async onModuleInit() {
        if (isEnvSet('EVM_PRIVATE_KEY_OVERRIDE')) {
            this.logger.verbose('AwsKmsService:: Using private key override mode');
            this.signer = new Wallet(process.env.EVM_PRIVATE_KEY_OVERRIDE!);
        } else {
            // Without private key override, AWS_KMS_KEY_ID must be provided
            if (!isEnvSet('AWS_KMS_KEY_ID')) {
                throw new Error('AWS_KMS_KEY_ID is required when not using private key override');
            }

            const kmsKeyId = process.env.AWS_KMS_KEY_ID!

            const region = isEnvSet('AWS_DEFAULT_REGION') ? process.env.AWS_DEFAULT_REGION! : null;
            const accessKeyId = isEnvSet('AWS_ACCESS_KEY_ID') ? process.env.AWS_ACCESS_KEY_ID! : null;
            const secretAccessKey = isEnvSet('AWS_SECRET_ACCESS_KEY') ? process.env.AWS_SECRET_ACCESS_KEY! : null;

            if (accessKeyId && secretAccessKey && region) {
                this.logger.verbose('AwsKmsService:: Using AWS KMS with explicit credentials');
                this.kmsClient = new KMSClient({
                    region,
                    credentials: { accessKeyId, secretAccessKey }
                });
            } else {
                this.logger.verbose('AwsKmsService:: Using AWS KMS with IAM role');
                this.kmsClient = new KMSClient();
            }

            this.signer = new AwsKmsSigner(this.kmsClient, kmsKeyId);
        }

        // Validate signer by testing message signing and verification
        const address = await this.signer.getAddress();
        const testMessage = 'KMS Signer Validation';
        const signature = await this.signer.signMessage(testMessage);
        const recoveredAddress = verifyMessage(testMessage, signature);

        if (recoveredAddress.toLowerCase() !== address.toLowerCase()) {
            throw new Error('Signer validation failed - signature verification mismatch');
        }

        this.logger.verbose(`AwsKmsService:: EVM Oracle initialized with address: ${address}`);
    }

    getSigner() {
        return this.signer;
    }
}

/**
 * Checks if an environment variable is set and non-empty.
 * @param key - The name of the environment variable to check.
 * @returns True if the environment variable is set and its trimmed length > 0, false otherwise.
 */
function isEnvSet(key: string): boolean {
    const value = process.env[key];
    return !!value && value.trim().length > 0;
}