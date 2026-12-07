import Fastify, { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { config } from './config/env.js';
import { errorHandler } from './middleware/error.middleware.js';
import { setupRoutes } from './routes/index.js';
import { IUserRepository } from './repositories/interfaces/user.repository.interface.js';
import { ISessionRepository } from './repositories/interfaces/session.repository.interface.js';
import { IPostRepository } from './repositories/interfaces/post.repository.interface.js';
import { IContactRepository } from './repositories/interfaces/contact.repository.interface.js';
import { IInteractionRepository } from './repositories/interfaces/interaction.repository.interface.js';
import { IAnalyticsRepository } from './repositories/interfaces/analytics.repository.interface.js';
import { ITagRepository } from './repositories/interfaces/tag.repository.interface.js';
import { IReportRepository } from './repositories/interfaces/report.repository.interface.js';
import { UserDrizzleRepository } from './repositories/drizzle/user.drizzle.repository.js';
import { SessionDrizzleRepository } from './repositories/drizzle/session.drizzle.repository.js';
import { PostDrizzleRepository } from './repositories/drizzle/post.drizzle.repository.js';
import { ContactDrizzleRepository } from './repositories/drizzle/contact.drizzle.repository.js';
import { InteractionDrizzleRepository } from './repositories/drizzle/interaction.drizzle.repository.js';
import { AnalyticsDrizzleRepository } from './repositories/drizzle/analytics.drizzle.repository.js';
import { TagDrizzleRepository } from './repositories/drizzle/tag.drizzle.repository.js';
import { ReportDrizzleRepository } from './repositories/drizzle/report.drizzle.repository.js';
import { AuthService } from './services/auth.service.js';
import { PostService } from './services/post.service.js';
import { ContactService } from './services/contact.service.js';
import { AdminService } from './services/admin.service.js';
import { UserService } from './services/user.service.js';
import { InteractionService } from './services/interaction.service.js';
import { AnalyticsService } from './services/analytics.service.js';
import { TagService } from './services/tag.service.js';
import { AuthController } from './controllers/auth.controller.js';
import { PostController } from './controllers/post.controller.js';
import { ContactController } from './controllers/contact.controller.js';
import { AdminController } from './controllers/admin.controller.js';
import { UserController } from './controllers/user.controller.js';
import { InteractionController } from './controllers/interaction.controller.js';
import { AnalyticsController } from './controllers/analytics.controller.js';
import { TagController } from './controllers/tag.controller.js';
import { RealtimeService } from './services/realtime.service.js';
import { EmailService, IEmailService } from './services/email.service.js';
import { RealtimeController } from './controllers/realtime.controller.js';
import { registerObservabilityRoutes, ObservabilityChecks } from './routes/observability.routes.js';
import { extractVerifiedUserId, globalRateLimitKey } from './utils/rate-limit-keys.js';
import { checkRedisHealth, createRateLimitRedisClient, RedisRateLimitClient } from './utils/redis.js';

export interface AppDependencies {
  userRepository?: IUserRepository;
  sessionRepository?: ISessionRepository;
  postRepository?: IPostRepository;
  contactRepository?: IContactRepository;
  interactionRepository?: IInteractionRepository;
  analyticsRepository?: IAnalyticsRepository;
  tagRepository?: ITagRepository;
  reportRepository?: IReportRepository;
  realtimeService?: RealtimeService;
  emailService?: IEmailService;
  observabilityChecks?: ObservabilityChecks;
  redisClient?: RedisRateLimitClient | null;
  enableRateLimitInTest?: boolean;
}

export const createApp = async (dependencies?: AppDependencies): Promise<FastifyInstance> => {
  const fastify = Fastify({
    trustProxy: config.server.trustProxy,
    logger: {
      level: config.nodeEnv === 'development' ? 'info' : 'warn',
    },
  });

  // Global Error Handler
  fastify.setErrorHandler(errorHandler);

  // Security Headers (OWASP Recommended)
  await fastify.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
  });

  // CORS
  const allowedOrigins = Array.from(
    new Set(
      config.nodeEnv === 'production'
        ? config.allowedClientOrigins
        : [...config.allowedClientOrigins, 'http://localhost:5173', 'http://localhost:3000'].filter(Boolean)
    )
  );
  await fastify.register(cors, {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  // Rate Limiting (in-memory on free/single instance; shared Redis when REDIS_URL is configured)
  const ownsRedisClient = dependencies?.redisClient === undefined && config.rateLimit.store === 'redis' && Boolean(config.redis.url);
  const resolvedRedisClient: RedisRateLimitClient | null =
    dependencies?.redisClient !== undefined
      ? dependencies.redisClient
      : ownsRedisClient
      ? createRateLimitRedisClient(config.redis.url)
      : null;

  await fastify.register(rateLimit, {
    global: true,
    keyGenerator: globalRateLimitKey,
    max: (req) => (extractVerifiedUserId(req) ? 250 : 120),
    timeWindow: '1 minute',
    skipOnError: true,
    nameSpace: 'pp:rl:',
    ...(resolvedRedisClient ? { redis: resolvedRedisClient } : {}),
    allowList: () => config.nodeEnv === 'test' && !dependencies?.enableRateLimitInTest,
  });

  // Cookies (HttpOnly session tokens)
  await fastify.register(cookie, {
    secret: config.jwtSecret,
    hook: 'onRequest',
  });

  if (config.server.enableSwagger) {
    // OpenAPI / Swagger Documentation (non-production)
    await fastify.register(swagger, {
      openapi: {
        info: {
          title: 'Pending Push API Documentation',
          description: 'High-performance REST API powering the Pending Push publishing platform',
          version: '2.0.0',
        },
        servers: [
          {
            url: `http://${config.host}:${config.port}`,
            description: 'Development Server',
          },
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
            },
          },
        },
      },
    });

    await fastify.register(swaggerUi, {
      routePrefix: '/documentation',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
      },
    });
  }

  // Health and root check
  fastify.get('/', async (_request: FastifyRequest, reply: FastifyReply) => {
    return reply.status(200).send({
      success: true,
      message: 'Welcome to Pending Push API (Fastify Engine)',
      ...(config.nodeEnv !== 'production' ? { docs: '/documentation' } : {}),
      status: 'healthy',
      timestamp: new Date().toISOString(),
    });
  });

  registerObservabilityRoutes(fastify, {
    ...dependencies?.observabilityChecks,
    ...(dependencies?.observabilityChecks?.checkRedis
      ? { checkRedis: dependencies.observabilityChecks.checkRedis }
      : resolvedRedisClient
      ? { checkRedis: () => checkRedisHealth(resolvedRedisClient) }
      : {}),
  });

  // Dependency Injection Wiring
  const userRepository = dependencies?.userRepository || new UserDrizzleRepository();
  const sessionRepository = dependencies?.sessionRepository || new SessionDrizzleRepository();
  const tagRepository = dependencies?.tagRepository || new TagDrizzleRepository();
  const postRepository = dependencies?.postRepository || new PostDrizzleRepository(tagRepository);
  const contactRepository = dependencies?.contactRepository || new ContactDrizzleRepository();
  const interactionRepository = dependencies?.interactionRepository || new InteractionDrizzleRepository();
  const analyticsRepository = dependencies?.analyticsRepository || new AnalyticsDrizzleRepository();
  const reportRepository = dependencies?.reportRepository || new ReportDrizzleRepository();

  fastify.decorate('userRepository', userRepository);

  const emailService = dependencies?.emailService || new EmailService();
  const authService = new AuthService(userRepository, sessionRepository, emailService);
  const postService = new PostService(postRepository, reportRepository);
  const contactService = new ContactService(contactRepository);
  const adminService = new AdminService(
    userRepository,
    postRepository,
    contactRepository,
    analyticsRepository,
    sessionRepository,
    reportRepository
  );
  const userService = new UserService(userRepository);
  const analyticsService = new AnalyticsService(analyticsRepository, userRepository);
  const tagService = new TagService(tagRepository);
  const realtimeService = dependencies?.realtimeService || new RealtimeService();

  fastify.addHook('onClose', async () => {
    realtimeService.disconnect();
    if (ownsRedisClient && resolvedRedisClient) {
      await resolvedRedisClient.quit().catch(() => {
        resolvedRedisClient.disconnect();
      });
    }
  });

  const authController = new AuthController(authService);
  const postController = new PostController(postService);
  const contactController = new ContactController(contactService);
  const adminController = new AdminController(authService, adminService);
  const userController = new UserController(userService);
  const interactionService = new InteractionService(interactionRepository, postRepository, userRepository, realtimeService);
  const interactionController = new InteractionController(interactionService);
  const analyticsController = new AnalyticsController(analyticsService);
  const tagController = new TagController(tagService, postService);
  const realtimeController = new RealtimeController(realtimeService);

  await setupRoutes(fastify, {
    authController,
    postController,
    contactController,
    adminController,
    userController,
    interactionController,
    analyticsController,
    tagController,
    realtimeController,
  });

  return fastify;
};
