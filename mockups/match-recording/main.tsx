import React from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import { Agentation } from 'agentation';
import '@mantine/core/styles.css';
import './styles.css';
import './history.css';
import { RecordingMockup } from './recording-mockup';

const theme = createTheme({ primaryColor: 'teal', fontFamily: 'ui-sans-serif, system-ui, sans-serif', defaultRadius: 'md' });
createRoot(document.getElementById('root')!).render(<React.StrictMode><MantineProvider theme={theme}><RecordingMockup />{import.meta.env.DEV && <Agentation />}</MantineProvider></React.StrictMode>);
