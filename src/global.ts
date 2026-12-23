// Script-tag build: window.Mask3 with everything, plus data-mask auto setup and the jQuery plugin when jQuery is on the page.
import * as api from './index';
import { autoMask } from './auto';
import { card } from './card';
import { validateForm } from './form';
import { maskSelect3 } from './select3';
import { tel3Field } from './tel3';
import './frameworks/jquery';

export default { ...api, autoMask, card, validateForm, maskSelect3, tel3Field };
