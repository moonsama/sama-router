import { ApolloClient, DefaultOptions, HttpLink, InMemoryCache, gql } from "@apollo/client/core";
import fetch from 'cross-fetch';
import * as Joi from "joi";
import type { Chain } from "../generated/prisma/client";
import { TokenDto } from "../oracle/dto/index.dto";
import { StandardizedTokenWithAmountAndAccountType, standardizeTokenWithAmountAndAccount } from "../oracle/oracle.utils";
import { StringAssetType } from "./constants";

export async function lookupHashFromIndexer(chain: Chain, hash: string): Promise<IndexerLookupResult | null> {
    const funcCallPrefix = `lookupHashFromIndexer:: hash: ${hash} chainId: ${chain.id}`
    //safety validation
    const schema = Joi.object({
        chain: Joi.object({
            id: Joi.number().integer().positive().required(), // chain.id must be a positive integer
            multiverseV3Address: Joi.string()
                .pattern(/^0x[a-f0-9]{40}$/)
                .required(), // Valid lowercase EVM address
            indexerUrl: Joi.string().uri().required(), // URL validation for indexerUrl
        }).required(),
        hash: Joi.string()
            .pattern(/^0x[a-f0-9]+$/) // Only lowercase hex characters allowed
            .min(11)               // Length must be greater than 10 characters
            .required(),
    });

    const { error } = schema.validate({ chain: { id: chain.id, multiverseV3Address: chain.multiverseV3Address, indexerUrl: chain.indexerUrl }, hash });
    if (error) {
        console.log(`${funcCallPrefix} validation error: ${error.message}`);
        return null;
    }

    const defaultOptions: DefaultOptions = {
        watchQuery: {
            fetchPolicy: 'no-cache',
            errorPolicy: 'ignore',
        },
        query: {
            fetchPolicy: 'no-cache',
            errorPolicy: 'all',
        },
    }
    const client = new ApolloClient({
        link: new HttpLink({ uri: chain.indexerUrl, fetch }),
        cache: new InMemoryCache({ addTypename: false }), //{ addTypename: false } prevents caching
        defaultOptions,
        ssrMode: false
    });

    const query = gql`{
  portalOperations(
    where: {
      operationHash_eq: "${hash}", 
      portalContract: {
        chain_eq: C${chain.id}, 
        address_eq: "${chain.multiverseV3Address}"
      }
    }
  ) {
    amount
    owner {
        address
    }
    transaction {
      hash
      time
    }
    portalContract {
      address
      chain
    }
    operationType
    operationHash
    asset {
      assetId
      collection {
        assetAddress
      }
    }
  }
}`
    let result

    try {
        result = await client.query(
            {
                query
            }
        )

        const operation = result?.data?.portalOperations?.[0]
        if (!!operation) {

            const token: TokenDto = {
                chainId: chain.id,
                assetType: operation.asset.assetAddress === "0x0000000000000000000000000000000000000000" ? StringAssetType.NATIVE : StringAssetType.ERC20,
                address: operation.asset.collection.assetAddress,
                tokenId: parseInt(operation.asset.assetId),
            }
            const owner = operation.owner
            const result = {
                token: standardizeTokenWithAmountAndAccount(token, operation.amount, owner.address),
                transactionHash: operation.transaction.hash,
                transactionTime: new Date(parseInt(operation.transaction.time)),
                operationType: operation.operationType,
            }


            if (operation.operationHash !== hash) {
                console.log(`${funcCallPrefix} indexer returned wrong hash: ${operation.operationHash} expected: ${hash}`)
                return null
            }

            if (operation.portalContract.chain !== `C${chain.id}`) {
                console.log(`${funcCallPrefix} indexer returned wrong chain: ${operation.portalContract.chain} expected: C${chain.id}`)
                return null
            }
            const contractAddress = operation.portalContract.address

            if (contractAddress !== chain.multiverseV3Address) {
                console.log(`${funcCallPrefix} indexer returned wrong contract address: ${contractAddress} expected: ${chain.multiverseV3Address}`)
                return null
            }

            return result
        } else {
            return null

        }
    } catch (e) {
        console.log(`${funcCallPrefix} indexer lookup error occurred`);

        // First check if it's an ApolloError
        if ('networkError' in e && e.networkError) {
            console.log('Apollo Network Error:');
            const networkError = e.networkError as any;

            if (networkError.statusCode === 400 && networkError.result?.errors) {
                console.log(`400 Bad Request Error Details:`);
                networkError.result.errors.forEach((err: any, index: number) => {
                    console.log(`Error ${index + 1}:`, JSON.stringify(err, null, 2));
                });
            } else {
                console.log('Network Error Details:', JSON.stringify(networkError, null, 2));
            }
        }
        // Check if it's a GraphQL error
        else if ('graphQLErrors' in e && e.graphQLErrors?.length > 0) {
            console.log('GraphQL Errors:');
            e.graphQLErrors.forEach((err: any, index: number) => {
                console.log(`Error ${index + 1}:`, JSON.stringify(err, null, 2));
            });
        }
        // Check if it's a Joi validation error
        else if ('details' in e && Array.isArray(e.details)) {
            console.log('Validation Error Details:');
            e.details.forEach((detail: any, index: number) => {
                console.log(`Detail ${index + 1}:`, JSON.stringify(detail, null, 2));
            });
        }
        // Generic error handling
        else {
            console.log('Error:', e.message || e);
        }

        // Log the full error for debugging
        console.log('Full error:', e);

        throw e;
    }
}

export type IndexerLookupResult = {
    token: StandardizedTokenWithAmountAndAccountType,
    transactionHash: string,
    transactionTime: Date,
    operationType: string
}