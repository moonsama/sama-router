import { Injectable, Logger } from '@nestjs/common';
import { hexlify, randomBytes, verifyMessage } from 'ethers';
import { NONCE_MESSAGE_PREFIX, NONCE_VALIDITY_PERIOD_MS } from '../common/constants';
import { makeid } from '../common/helper';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NonceService {
    private readonly logger = new Logger(NonceService.name);

    constructor(private readonly prisma: PrismaService) { }

    private generateNonce() {
        const nonceBytes = randomBytes(16); // generate 16 bytes of random data
        const nonce = hexlify(nonceBytes); // convert to a hexadecimal string
        return nonce;
    }

    async createNonce(account: string): Promise<string> {
        const funcCallPrefix = `[${makeid(5)}] createNonce:: account: ${account}`;

        const nonce = this.generateNonce();
        const expiry = new Date(Date.now() + NONCE_VALIDITY_PERIOD_MS);
        this.logger.debug(`${funcCallPrefix} generated nonce: ${nonce} expiry: ${expiry.toISOString()}}`);

        await this.prisma.nonce.upsert({
            where: { account },
            update: { nonce, expiry },
            create: { account, nonce, expiry },
        });

        return nonce;
    }

    async validateNonce(account: string, signedMessage: string): Promise<boolean> {
        const funcCallPrefix = `[${makeid(5)}] validateNonce:: account: ${account}`;
        if (isValidSignature(signedMessage) === false) {
            this.logger.debug(`${funcCallPrefix} invalid signature.`);
            return false;
        }
        const nonceEntity = await this.prisma.nonce.findUnique({
            where: { account },
        });

        if (!nonceEntity) {
            this.logger.debug(`${funcCallPrefix} no account entry in db.`);
            return false;
        }

        // Re-create the original message
        const originalMessage = NONCE_MESSAGE_PREFIX + nonceEntity.nonce;

        // Verify the signer's address
        const signerAddress = verifyMessage(originalMessage, signedMessage);
        if (signerAddress.toLowerCase() !== nonceEntity.account) {
            this.logger.debug(`${funcCallPrefix} unable to verify message signerAddress: ${signerAddress} expected ${account}.`);
            return false;
        }

        if (nonceEntity.expiry && new Date() > nonceEntity.expiry) {
            this.logger.debug(`${funcCallPrefix} nonce expired.`);
            await this.prisma.nonce.update({
                where: { account },
                data: { nonce: null, expiry: null },
            });
            return false;
        }

        // Atomically consume the nonce by updating only if it matches
        const updateResult = await this.prisma.nonce.updateMany({
            where: { account, nonce: nonceEntity.nonce },
            data: { nonce: null, expiry: null },
        });

        if (updateResult.count === 1) {
            this.logger.debug(`${funcCallPrefix} nonce is now consumed.`);
            return true;
        } else {
            this.logger.debug(`${funcCallPrefix} nonce was likely just used, invalid.`);
            return false;
        }
    }
}

function isValidSignature(signature: string) {
    // Signature should be a 65-byte hexadecimal string (130 characters long, or 132 with '0x')
    return typeof signature === 'string' && /^(0x)?[0-9a-fA-F]{130}$/.test(signature);
}