import { useContext } from 'react';
import { CaptchaContext } from '../components/captcha/captchaContext';

export const useCaptcha = () => {
    const context = useContext(CaptchaContext);

    if (context === undefined) {
        throw new Error(
            'useCaptcha must be used within a CaptchaContextController'
        );
    }
    return context;
};
