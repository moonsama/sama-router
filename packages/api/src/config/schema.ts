import * as Joi from "joi";

export const envValidationSchema = () => {
    return Joi.object({

        DATABASE_URL: Joi.string().uri().required(),

        // RECAPTCHA
        RECAPTCHA_SITEKEY: Joi.string().required(),
        RECAPTCHA_SECRETKEY: Joi.string().required(),

        // KMS / Private Key (one of these must be set)
        EVM_PRIVATE_KEY_OVERRIDE: Joi.string().optional(),
        AWS_KMS_KEY_ID: Joi.string().optional(),
        AWS_ACCESS_KEY_ID: Joi.string().optional(),
        AWS_SECRET_ACCESS_KEY: Joi.string().optional(),
        AWS_DEFAULT_REGION: Joi.string().optional(),

    });
};