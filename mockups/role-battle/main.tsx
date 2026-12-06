import React from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import '@mantine/core/styles.css';
import './styles.css';
import { App } from './app';
const theme=createTheme({primaryColor:'teal',fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',headings:{fontFamily:'inherit',fontWeight:'500'},defaultRadius:'md'});
createRoot(document.getElementById('root')!).render(<React.StrictMode><MantineProvider theme={theme}><App/>{import.meta.env.DEV&&<Agentation/>}</MantineProvider></React.StrictMode>);
