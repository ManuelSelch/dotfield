import React from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import '@mantine/core/styles.css';
import './styles.css';
import { App } from './app';

const theme=createTheme({
  primaryColor:'teal',
  colors:{teal:['#eaf6f2','#d1eae2','#a3d4c9','#75bdae','#4ea18f','#348a7c','#267c72','#1c675e','#13564e','#09463e']},
  fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  headings:{fontFamily:'inherit',fontWeight:'500'},
  defaultRadius:'md'
});
createRoot(document.getElementById('root')!).render(<React.StrictMode><MantineProvider theme={theme}><App/>{import.meta.env.DEV&&<Agentation/>}</MantineProvider></React.StrictMode>);
