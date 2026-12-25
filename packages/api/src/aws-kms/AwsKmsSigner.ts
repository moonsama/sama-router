// Adapted for ethers v6 from community "sign Ethereum transactions with AWS KMS"
// examples (e.g. https://github.com/rjchow-pimco/ethers-aws-kms-signer and the
// widely-shared gist by Lucas Henning, both MIT-licensed). Rewritten to extend
// ethers' AbstractSigner. See aws-kms-utils.ts for the ASN.1/secp256k1 helpers.
import { KMSClient } from "@aws-sdk/client-kms";
import { AbstractSigner, assertArgument, copyRequest, ethers, getAddress, hashMessage, Provider, resolveAddress, resolveProperties, Signature, Transaction, TransactionLike, TransactionRequest, TypedDataDomain, TypedDataField } from "ethers";
import { determineCorrectV, getKmsRawPublicKey, kmsPublicKeyToEthereumAddress, requestKmsSignature } from "./aws-kms-utils";

export class AwsKmsSigner extends AbstractSigner {
    private kmsClient: KMSClient;
    private kmsKeyId: string;
    private ethereumAddress?: string
    constructor(
        kmsClient: KMSClient,
        kmsKeyId: string,
        provider?: Provider
    ) {
        super(provider);
        this.kmsClient = kmsClient;
        this.kmsKeyId = kmsKeyId;
    }



    async _signDigest(digestString: string): Promise<string> {
        const digestBuffer = Buffer.from(ethers.getBytes(digestString));
        const sig = await requestKmsSignature(digestBuffer, this.kmsClient, this.kmsKeyId);
        const ethAddr = await this.getAddress();
        const { v } = determineCorrectV(digestBuffer, sig.r, sig.s, ethAddr);
        return ethers.Signature.from({
            v,
            r: `0x${sig.r.toString(16)}`,
            s: `0x${sig.s.toString(16)}`,
        }).serialized;
    }

    async getAddress(): Promise<string> {
        if (this.ethereumAddress === undefined) {
            const kmsPublicKey = await getKmsRawPublicKey(this.kmsClient, this.kmsKeyId);
            this.ethereumAddress = kmsPublicKeyToEthereumAddress(kmsPublicKey);
        }
        return this.ethereumAddress
    }

    async signMessage(message: string | Uint8Array): Promise<string> {
        const msgHash = hashMessage(message);
        return this._signDigest(msgHash);
    }

    /*
    official from ethers v6 repo
    async signTransaction(tx: TransactionRequest): Promise<string> {
        tx = copyRequest(tx);

        // Replace any Addressable or ENS name with an address
        const { to, from } = await resolveProperties({
            to: (tx.to ? resolveAddress(tx.to, this.provider): undefined),
            from: (tx.from ? resolveAddress(tx.from, this.provider): undefined)
        });

        if (to != null) { tx.to = to; }
        if (from != null) { tx.from = from; }

        if (tx.from != null) {
            assertArgument(getAddress(<string>(tx.from)) === this.address,
                "transaction from address mismatch", "tx.from", tx.from);
            delete tx.from;
        }

        // Build the transaction
        const btx = Transaction.from(<TransactionLike<string>>tx);
        btx.signature = this.signingKey.sign(btx.unsignedHash);

        return btx.serialized;
    }
    */
    //https://github.com/ethers-io/ethers.js/blob/22c081e1cd617b43d267fd4b29cd92ada5fc7e43/src.ts/wallet/base-wallet.ts#L71
    async signTransaction(tx: TransactionRequest): Promise<string> {
        tx = copyRequest(tx);

        // Replace any Addressable or ENS name with an address
        const { to, from } = await resolveProperties({
            to: (tx.to ? resolveAddress(tx.to, this.provider) : undefined),
            from: (tx.from ? resolveAddress(tx.from, this.provider) : undefined)
        });

        if (to != null) { tx.to = to; }
        if (from != null) { tx.from = from; }

        if (tx.from != null) {
            assertArgument(getAddress(<string>(tx.from)) === this.ethereumAddress,
                "transaction from address mismatch", "tx.from", tx.from);
            delete tx.from;
        }

        const btx = Transaction.from(<TransactionLike<string>>tx);
        const serializedSignature = await this._signDigest(btx.unsignedHash);
        const unserializedSignature = Signature.from(serializedSignature)
        btx.signature = unserializedSignature;
        return btx.serialized;
    }

    async signTypedData(
        domain: TypedDataDomain,
        types: Record<string, Array<TypedDataField>>,
        value: Record<string, any>,
    ): Promise<string> {
        return ""
    }

    connect(provider: Provider): AwsKmsSigner {
        return new AwsKmsSigner(this.kmsClient, this.kmsKeyId, provider);
    }
}
