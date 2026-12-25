import { GetPublicKeyCommand, KMSClient, SignCommand } from "@aws-sdk/client-kms";
import * as asn1 from "asn1.js";
import { getAddress, keccak256, recoverAddress } from "ethers";

/* this asn1.js library has some funky things going on */
/* eslint-disable func-names */

const EcdsaSigAsnParse: { decode: (asnStringBuffer: Buffer, format: "der") => { r: bigint; s: bigint } } = asn1.define(
    "EcdsaSig",
    function (this: any) {
        // parsing this according to https://tools.ietf.org/html/rfc3279#section-2.2.3
        this.seq().obj(this.key("r").int(), this.key("s").int());
    }
);
const EcdsaPubKey = asn1.define("EcdsaPubKey", function (this: any) {
    // parsing this according to https://tools.ietf.org/html/rfc5480#section-2
    this.seq().obj(this.key("algo").seq().obj(this.key("a").objid(), this.key("b").objid()), this.key("pubKey").bitstr());
});

export async function getKmsRawPublicKey(kmsClient: KMSClient, kmsKeyId: string): Promise<Buffer> {
    const command = new GetPublicKeyCommand({ KeyId: kmsKeyId });

    // Send the command to AWS KMS
    const response = await kmsClient.send(command);
    if (!response.PublicKey) {
        throw new Error('Public key not found for the given KeyId.');
    }

    //convert to js buffer
    const publicKeyBuffer = Buffer.from(response.PublicKey);
    return publicKeyBuffer
}


export function kmsPublicKeyToEthereumAddress(publicKey: Buffer): string {
    // The public key is ASN1 encoded in a format according to
    // https://tools.ietf.org/html/rfc5480#section-2
    // I used https://lapo.it/asn1js to figure out how to parse this
    // and defined the schema in the EcdsaPubKey object
    const res = EcdsaPubKey.decode(publicKey, "der");
    let pubKeyBuffer: Buffer = res.pubKey.data;
    // The public key starts with a 0x04 prefix that needs to be removed
    // more info: https://www.oreilly.com/library/view/mastering-ethereum/9781491971932/ch04.html
    pubKeyBuffer = pubKeyBuffer.slice(1, pubKeyBuffer.length);

    const address = keccak256(pubKeyBuffer); // keccak256 hash of publicKey
    const lowercaseAddress = `0x${address.slice(-40)}`; // take last 20 bytes as ethereum adress
    const checkSummedAddress = getAddress(lowercaseAddress) //ethereum wallet uses check summed address so lets also use
    return checkSummedAddress;
}

export function findEthereumSig(signature: Buffer) {
    const decoded = EcdsaSigAsnParse.decode(signature, "der");
    const { r: rBN, s: sBN } = decoded;
    const r = BigInt(rBN.toString());
    const s = BigInt(sBN.toString());
    const secp256k1N = BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"); // max value on the curve
    const secp256k1halfN = secp256k1N / 2n; // half of the curve
    // Because of EIP-2 not all elliptic curve signatures are accepted
    // the value of s needs to be SMALLER than half of the curve
    // i.e. we need to flip s if it's greater than half of the curve
    // if s is less than half of the curve, we're on the "good" side of the curve, we can just return
    return { r, s: s > secp256k1halfN ? secp256k1N - s : s };
}


export async function requestKmsSignature(buffer: Buffer, kmsClient: KMSClient, kmsKeyId: string) {
    const command = new SignCommand({
        KeyId: kmsKeyId,
        Message: buffer,
        SigningAlgorithm: 'ECDSA_SHA_256',
        MessageType: 'DIGEST',
    });
    const response = await kmsClient.send(command);

    if (!response.Signature) {
        throw new Error('AWS KMS failed to return a signature.');
    }



    return findEthereumSig(Buffer.from(response.Signature));
}

function recoverPubKeyFromSig(msg: Buffer, r: bigint, s: bigint, v: number) {
    return recoverAddress(`0x${msg.toString("hex")}`, {
        r: `0x${r.toString(16)}`,
        s: `0x${s.toString(16)}`,
        v,
    });
}

export function determineCorrectV(msg: Buffer, r: bigint, s: bigint, expectedEthAddr: string) {
    // This is the wrapper function to find the right v value
    // There are two matching signatues on the elliptic curve
    // we need to find the one that matches to our public key
    // it can be v = 27 or v = 28
    let v = 27;
    let pubKey = recoverPubKeyFromSig(msg, r, s, v);
    if (pubKey.toLowerCase() !== expectedEthAddr.toLowerCase()) {
        // if the pub key for v = 27 does not match
        // it has to be v = 28
        v = 28;
        pubKey = recoverPubKeyFromSig(msg, r, s, v);
    }
    return { pubKey, v };
}