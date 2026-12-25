
export const loadEnv = () => {

    return {
        database: {
            url: process.env.DATABASE_URL,
        },
        recaptcha: {
            sitekey: process.env.RECAPTCHA_SITEKEY,
            secret: process.env.RECAPTCHA_SECRETKEY,
        }
    };
};

export const loadAll = async () => {
    return { ...loadEnv() };
};