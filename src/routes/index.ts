import { Router } from 'express';
import authRoutes from './auth';
import ticketRoutes from './tickets';
import chatRoutes from './chat';
import teamRoutes from './teams';
import categoryRoutes from './categories';
import websocketRoutes from './websocket';
import notificationRoutes from './notifications';
import performanceRoutes from './performance';

const router = Router();

// Mount route modules
router.use('/auth', authRoutes);
router.use('/tickets', ticketRoutes);
router.use('/chat', chatRoutes);
router.use('/teams', teamRoutes);
router.use('/categories', categoryRoutes);
router.use('/websocket', websocketRoutes);
router.use('/notifications', notificationRoutes);
router.use('/performance', performanceRoutes);

export default router;