# POWERGRID Unified IT Ticketing System

An AI-powered unified IT ticketing system that consolidates multiple support channels (GLPI, Solman, email) into a single intelligent interface.

## Features

- 🤖 AI-powered chatbot for intelligent ticket routing
- 🔄 Real-time synchronization with existing systems (GLPI, Solman)
- 📧 Email-to-ticket conversion
- 📱 Progressive Web App (PWA) for mobile support
- 🔐 JWT-based authentication and authorization
- 📊 Unified dashboard with real-time updates
- 🔍 Advanced search and filtering capabilities

## Tech Stack

- **Backend**: Node.js, Express.js, TypeScript
- **Database**: PostgreSQL with Redis caching
- **AI/NLP**: OpenAI GPT-4 API
- **Real-time**: Socket.io
- **Authentication**: JWT
- **Containerization**: Docker & Docker Compose

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- PostgreSQL 15+
- Redis 7+

### Development Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd powergrid-unified-ticketing
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start with Docker Compose**
   ```bash
   docker-compose up -d
   ```

5. **Run database migrations**
   ```bash
   npm run migrate:latest
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

The application will be available at `http://localhost:3000`

### Docker Development

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f app

# Stop services
docker-compose down

# Rebuild and start
docker-compose up --build
```

## API Endpoints

### Health Check
- `GET /health` - Application health status

### API Info
- `GET /api/v1` - API version and information

## Environment Variables

See `.env.example` for all available configuration options.

### Required Variables
- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` - Database configuration
- `REDIS_HOST`, `REDIS_PASSWORD` - Redis configuration
- `JWT_SECRET` - JWT signing secret (min 32 characters)
- `OPENAI_API_KEY` - OpenAI API key for AI features

## Database

The application uses PostgreSQL with Knex.js for migrations and query building.

### Migration Commands
```bash
# Run latest migrations
npm run migrate:latest

# Rollback last migration
npm run migrate:rollback

# Run seeds
npm run seed:run
```

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage
npm test -- --coverage
```

## Code Quality

```bash
# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format
```

## Production Deployment

1. **Build the application**
   ```bash
   npm run build
   ```

2. **Set production environment variables**
   ```bash
   export NODE_ENV=production
   # Set other production variables
   ```

3. **Start the application**
   ```bash
   npm start
   ```

## Architecture

The application follows a layered architecture:

- **Presentation Layer**: React PWA frontend
- **API Gateway**: Express.js with authentication middleware
- **Business Logic**: Service layer with domain logic
- **Data Layer**: PostgreSQL with Redis caching
- **Integration Layer**: Connectors for external systems

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please contact the POWERGRID IT Team or create an issue in the repository.