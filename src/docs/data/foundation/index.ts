/** Every runtime subpath module's public API, in import-surface order. */
import type { FoundationModule } from '../types.js';
import { configModule } from './config.js';
import { tokensModule } from './tokens.js';
import { motionModule } from './motion.js';
import { observersModule } from './observers.js';
import { inputModule } from './input.js';
import { utilsModule } from './utils.js';

export const foundationModules: FoundationModule[] = [
	configModule,
	tokensModule,
	motionModule,
	observersModule,
	inputModule,
	utilsModule
];
