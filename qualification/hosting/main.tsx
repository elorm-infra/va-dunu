import { createRoot } from 'react-dom/client';
import '../../src/styles/tokens.css';
import { Qualification } from './Qualification';

createRoot(document.getElementById('root')!).render(<Qualification />);
