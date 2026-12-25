import { extendTheme } from '@chakra-ui/react'
import Alert from './components/alert'
import Button from './components/button'
import Checkbox from './components/checkbox'
import Modal from './components/modal'
import colors from './foundations/colors'
import config from './foundations/config'
import fonts from './foundations/fonts'
import FormLabel from './components/form-label'
import Spinner from './components/spinner'
const overrides = {
    config,
    colors,
    fonts,
    components: {
        Button,
        Modal,
        Checkbox,
        Alert,
        FormLabel,
        Spinner
    },
}

export default extendTheme(overrides)