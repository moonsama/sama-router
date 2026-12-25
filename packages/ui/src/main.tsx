import { ChakraProvider } from '@chakra-ui/react';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Provider } from 'react-redux';
import ApplicationLoader from './components/ApplicationLoader';
import { CaptchaContextController } from './components/captcha/captchaContextController';
import SinglePage from './pages/SinglePage';
import store from './state';
import chakraTheme from './theme';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ChakraProvider theme={chakraTheme}>
      <CaptchaContextController>
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>
            <ApplicationLoader>
              <SinglePage></SinglePage>
            </ApplicationLoader>
          </QueryClientProvider>
        </Provider>
      </CaptchaContextController>
    </ChakraProvider>
  </React.StrictMode>
);
