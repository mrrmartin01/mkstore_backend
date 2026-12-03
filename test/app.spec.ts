import type { Server } from 'node:net';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { LoginDto } from '@modules/auth/dto/login.dto';
import type { CreateUserDto } from '@modules/users/dto/create-user.dto';
import { createHmac } from 'node:crypto';
import { PaymentStatus, Role } from '@prisma/client';
import * as pactum from 'pactum';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { PaystackClient } from '../src/modules/payments/paystack.client';
import { MailerService } from '../src/modules/mailer/mailer.service';

const paystackAmounts = new Map<string, number>();
const paystackOutcomes = new Map<string, string>();
const paystackRefunds: string[] = [];
const paystackMock = {
  initialize: (input: { reference: string; amountMinor: number }) => {
    paystackAmounts.set(input.reference, input.amountMinor);
    if (!paystackOutcomes.has(input.reference)) {
      paystackOutcomes.set(input.reference, 'success');
    }
    return Promise.resolve({
      reference: input.reference,
      authorizationUrl: 'https://checkout.paystack.com/e2e',
      accessCode: 'e2e-access',
    });
  },
  verify: (reference: string) =>
    Promise.resolve({
      reference,
      status: paystackOutcomes.get(reference) ?? 'success',
      amount: paystackAmounts.get(reference) ?? 0,
      currency: 'GHS',
      id: '1001',
      channel: 'card',
    }),
  refund: (reference: string) => {
    paystackRefunds.push(reference);
    return Promise.resolve({ reference, alreadyRefunded: false });
  },
};

describe('App (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let e2eCategoryId: string;
  let apiBase = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.LOG_LEVEL = 'fatal';
    process.env.PAYSTACK_SECRET_KEY = 'sk_test_e2e_hmac_secret_key_value';
    process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_e2e';
    process.env.PAYSTACK_CURRENCY = 'GHS';
    process.env.FRONTEND_URL = 'http://localhost:8080';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PaystackClient)
      .useValue(paystackMock)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );

    prisma = moduleRef.get(PrismaService);
    await prisma.review.deleteMany({});
    await prisma.wishlistItem.deleteMany({});
    await prisma.passwordResetToken.deleteMany({});
    await prisma.promotion.deleteMany({});
    await prisma.paymentAttempt.deleteMany({});
    await prisma.orderEvent.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({ where: { user: { email: { contains: '@e2e.test' } } } });
    await prisma.cartItem.deleteMany({});
    await prisma.cart.deleteMany({
      where: {
        OR: [{ user: { email: { contains: '@e2e.test' } } }, { guestToken: { not: null } }],
      },
    });
    await prisma.product.deleteMany({ where: { name: { contains: 'E2E' } } });
    await prisma.productCategory.deleteMany({ where: { name: { contains: 'E2E' } } });
    await prisma.user.deleteMany({ where: { email: { contains: '@e2e.test' } } });
    await prisma.storeSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', deliveryFee: 0, taxPercent: 0, vatPercent: 0 },
      update: { deliveryFee: 0, taxPercent: 0, vatPercent: 0 },
    });

    const category = await prisma.productCategory.create({
      data: { name: 'E2E Category', description: 'Test category', isActive: true },
    });
    e2eCategoryId = category.id;

    await app.init();

    await app.listen(0);

    const address = (app.getHttpServer() as Server).address();
    if (!address || typeof address === 'string') {
      throw new Error('HTTP server did not bind to a TCP port');
    }

    apiBase = `http://127.0.0.1:${address.port}/api/v1`;
    pactum.request.setBaseUrl(apiBase);
    pactum.request.setDefaultTimeout(15000);
  });

  afterAll(async () => {
    await prisma.review.deleteMany({});
    await prisma.wishlistItem.deleteMany({});
    await prisma.passwordResetToken.deleteMany({});
    await prisma.promotion.deleteMany({});
    await prisma.paymentAttempt.deleteMany({});
    await prisma.orderEvent.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({ where: { user: { email: { contains: '@e2e.test' } } } });
    await prisma.cartItem.deleteMany({});
    await prisma.cart.deleteMany({
      where: {
        OR: [{ user: { email: { contains: '@e2e.test' } } }, { guestToken: { not: null } }],
      },
    });
    await prisma.product.deleteMany({ where: { name: { contains: 'E2E' } } });
    await prisma.productCategory.deleteMany({ where: { name: { contains: 'E2E' } } });
    await prisma.user.deleteMany({ where: { email: { contains: '@e2e.test' } } });
    await prisma.storeSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', deliveryFee: 0, taxPercent: 0, vatPercent: 0 },
      update: { deliveryFee: 0, taxPercent: 0, vatPercent: 0 },
    });
    await app.close();
  });

  describe('Auth', () => {
    const signupDto: CreateUserDto = {
      email: 'testuser@e2e.test',
      password: 'IamSpiderMan!1',
      firstName: 'Peter',
      lastName: 'Parker',
    };
    const signInDto: LoginDto = {
      email: 'testuser@e2e.test',
      password: 'IamSpiderMan!1',
    };
    const weakPasswordSignUpDto: CreateUserDto = {
      email: 'weakpass@e2e.test',
      password: 'password123',
      firstName: 'Weak',
      lastName: 'Password',
    };
    const nonExistingUserSignInDto: LoginDto = {
      email: 'fakeuser@e2e.test',
      password: 'SomePassword!1',
    };
    const adminSignupDto: CreateUserDto = {
      email: 'admin@e2e.test',
      password: 'AdminPass!1',
      firstName: 'Admin',
      lastName: 'User',
      role: Role.ADMIN,
    };
    const otherSignupDto: CreateUserDto = {
      email: 'other@e2e.test',
      password: 'OtherPass!1',
      firstName: 'Other',
      lastName: 'User',
    };
    const cashierSignupDto: CreateUserDto = {
      email: 'cashier@e2e.test',
      password: 'CashierPass!1',
      firstName: 'Cashier',
      lastName: 'User',
      role: Role.CASHIER,
    };
    const managerSignupDto: CreateUserDto = {
      email: 'manager@e2e.test',
      password: 'ManagerPass!1',
      firstName: 'Sales',
      lastName: 'Manager',
      role: Role.SALES_MANAGER,
    };
    const inactiveSignupDto: CreateUserDto = {
      email: 'inactive@e2e.test',
      password: 'InactivePass!1',
      firstName: 'Inactive',
      lastName: 'User',
    };

    describe('POST /auth/register', () => {
      it('should throw if form is empty', async () => {
        await pactum.spec().post('/auth/register').withBody({}).expectStatus(400);
      });

      it('should throw if email is missing', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            password: signupDto.password,
            firstName: signupDto.firstName,
            lastName: signupDto.lastName,
          })
          .expectStatus(400);
      });

      it('should throw if password is missing', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            email: signupDto.email,
            firstName: signupDto.firstName,
            lastName: signupDto.lastName,
          })
          .expectStatus(400);
      });

      it('should throw if firstName is missing', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            email: 'missingname@e2e.test',
            password: signupDto.password,
            lastName: signupDto.lastName,
          })
          .expectStatus(400);
      });

      it('should throw if email is invalid', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            ...signupDto,
            email: 'not-an-email',
          })
          .expectStatus(400);
      });

      it('should throw if password is weak', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody(weakPasswordSignUpDto)
          .expectStatus(400);
      });

      it('should throw if unknown fields are sent', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withHeaders('X-Correlation-ID', 'e2e-correlation-id')
          .withBody({
            ...signupDto,
            email: 'noextra@e2e.test',
            isAdmin: true,
          })
          .expectStatus(400)
          .expectJsonLike({
            statusCode: 400,
            correlationId: 'e2e-correlation-id',
          });
      });

      it('should pass signup', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody(signupDto)
          .expectStatus(201)
          .expectJsonLike({
            data: {
              accessToken: /.*/,
              user: {
                email: signupDto.email,
                firstName: signupDto.firstName,
                lastName: signupDto.lastName,
                role: Role.CUSTOMER,
              },
            },
          })
          .stores('userAt', 'data.accessToken')
          .stores('userId', 'data.user.id');
      });

      it('should throw if email is taken', async () => {
        await pactum.spec().post('/auth/register').withBody(signupDto).expectStatus(409);
      });

      it('should pass admin signup', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            email: adminSignupDto.email,
            password: adminSignupDto.password,
            firstName: adminSignupDto.firstName,
            lastName: adminSignupDto.lastName,
          })
          .expectStatus(201)
          .stores('adminId', 'data.user.id');

        await prisma.user.update({
          where: { email: adminSignupDto.email },
          data: { role: Role.ADMIN },
        });

        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: adminSignupDto.email,
            password: adminSignupDto.password,
          })
          .expectStatus(200)
          .stores('adminAt', 'data.accessToken');
      });

      it('should pass other user signup', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody(otherSignupDto)
          .expectStatus(201)
          .stores('otherAt', 'data.accessToken')
          .stores('otherId', 'data.user.id');
      });

      it('should pass cashier signup', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            email: cashierSignupDto.email,
            password: cashierSignupDto.password,
            firstName: cashierSignupDto.firstName,
            lastName: cashierSignupDto.lastName,
          })
          .expectStatus(201)
          .stores('cashierId', 'data.user.id');

        await prisma.user.update({
          where: { email: cashierSignupDto.email },
          data: { role: Role.CASHIER },
        });

        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: cashierSignupDto.email,
            password: cashierSignupDto.password,
          })
          .expectStatus(200)
          .stores('cashierAt', 'data.accessToken');
      });

      it('should pass manager signup', async () => {
        await pactum
          .spec()
          .post('/auth/register')
          .withBody({
            email: managerSignupDto.email,
            password: managerSignupDto.password,
            firstName: managerSignupDto.firstName,
            lastName: managerSignupDto.lastName,
          })
          .expectStatus(201)
          .stores('managerId', 'data.user.id');

        await prisma.user.update({
          where: { email: managerSignupDto.email },
          data: { role: Role.SALES_MANAGER },
        });

        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: managerSignupDto.email,
            password: managerSignupDto.password,
          })
          .expectStatus(200)
          .stores('managerAt', 'data.accessToken');
      });

      it('should pass inactive user signup', async () => {
        await pactum.spec().post('/auth/register').withBody(inactiveSignupDto).expectStatus(201);
      });
    });

    describe('POST /auth/login', () => {
      it('should throw if form is empty', async () => {
        await pactum.spec().post('/auth/login').withBody({}).expectStatus(401);
      });

      it('should throw if email is missing', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody({ password: signInDto.password })
          .expectStatus(401);
      });

      it('should throw if password is missing', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody({ email: signInDto.email })
          .expectStatus(401);
      });

      it('should throw if user does not exist', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody(nonExistingUserSignInDto)
          .expectStatus(401);
      });

      it('should throw if password is wrong', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: signInDto.email,
            password: 'WrongPass!1',
          })
          .expectStatus(401);
      });

      it('should throw if account is inactive', async () => {
        await prisma.user.update({
          where: { email: inactiveSignupDto.email },
          data: { isActive: false },
        });

        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: inactiveSignupDto.email,
            password: inactiveSignupDto.password,
          })
          .expectStatus(401);
      });

      it('should pass login', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody(signInDto)
          .expectStatus(200)
          .expectJsonLike({
            data: {
              accessToken: /.*/,
              user: { email: signInDto.email },
            },
          })
          .stores('userAt', 'data.accessToken');
      });
    });
  });

  describe('Users', () => {
    const createUserDto: CreateUserDto = {
      email: 'created@e2e.test',
      password: 'CreatedPass!1',
      firstName: 'Created',
      lastName: 'User',
    };

    describe('GET /users/me', () => {
      it('should throw without a token', async () => {
        await pactum.spec().get('/users/me').expectStatus(401);
      });

      it('should throw with an invalid token', async () => {
        await pactum.spec().get('/users/me').withBearerToken('not-a-jwt').expectStatus(401);
      });

      it('should return the authenticated user', async () => {
        await pactum
          .spec()
          .get('/users/me')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              email: 'testuser@e2e.test',
              firstName: 'Peter',
              lastName: 'Parker',
            },
          });
      });
    });

    describe('GET /users', () => {
      it('should throw without a token', async () => {
        await pactum.spec().get('/users').expectStatus(401);
      });

      it('should deny a customer listing users', async () => {
        await pactum.spec().get('/users').withBearerToken('$S{userAt}').expectStatus(403);
      });

      it('should return a paginated list', async () => {
        await pactum
          .spec()
          .get('/users')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ page: 1, limit: 5, sortBy: 'email', sortOrder: 'asc' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              pagination: {
                page: 1,
                limit: 5,
              },
            },
          });
      });

      it('should clamp invalid pagination values', async () => {
        await pactum
          .spec()
          .get('/users')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ page: 0, limit: 500 })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              pagination: {
                page: 1,
                limit: 100,
              },
            },
          });
      });
    });

    describe('GET /users/:id', () => {
      it('should throw without a token', async () => {
        await pactum.spec().get('/users/{id}').withPathParams('id', '$S{userId}').expectStatus(401);
      });

      it('should throw if user does not exist', async () => {
        await pactum
          .spec()
          .get('/users/{id}')
          .withPathParams('id', 'nonexistent-user-id')
          .withBearerToken('$S{adminAt}')
          .expectStatus(404);
      });

      it('should deny a customer viewing another profile', async () => {
        await pactum
          .spec()
          .get('/users/{id}')
          .withPathParams('id', '$S{otherId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(403);
      });

      it('should return a user by id', async () => {
        await pactum
          .spec()
          .get('/users/{id}')
          .withPathParams('id', '$S{userId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: { email: 'testuser@e2e.test' },
          });
      });
    });

    describe('POST /users', () => {
      it('should throw without a token', async () => {
        await pactum.spec().post('/users').withBody(createUserDto).expectStatus(401);
      });

      it('should deny a customer creating users', async () => {
        await pactum
          .spec()
          .post('/users')
          .withBearerToken('$S{userAt}')
          .withBody({})
          .expectStatus(403);
      });

      it('should create a user', async () => {
        await pactum
          .spec()
          .post('/users')
          .withBearerToken('$S{adminAt}')
          .withBody(createUserDto)
          .expectStatus(201)
          .expectJsonLike({
            data: { email: createUserDto.email },
          })
          .stores('createdUserId', 'data.id');
      });

      it('should throw if email is taken', async () => {
        await pactum
          .spec()
          .post('/users')
          .withBearerToken('$S{adminAt}')
          .withBody(createUserDto)
          .expectStatus(409);
      });

      it('should search users by name or email', async () => {
        await pactum
          .spec()
          .get('/users')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'created@e2e.test' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ email: 'created@e2e.test' }],
            },
          });
      });
    });

    describe('PATCH /users/:id', () => {
      it('should throw without a token', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{userId}')
          .withBody({ firstName: 'Updated' })
          .expectStatus(401);
      });

      it('should throw if a user updates someone else', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{otherId}')
          .withBearerToken('$S{userAt}')
          .withBody({ firstName: 'Hacked' })
          .expectStatus(403);
      });

      it('should throw if the new email belongs to another user', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{userId}')
          .withBearerToken('$S{userAt}')
          .withBody({ email: 'other@e2e.test' })
          .expectStatus(409);
      });

      it('should throw if user does not exist', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', 'nonexistent-user-id')
          .withBearerToken('$S{adminAt}')
          .withBody({ firstName: 'Ghost' })
          .expectStatus(404);
      });

      it('should update own profile', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{userId}')
          .withBearerToken('$S{userAt}')
          .withBody({ firstName: 'Spidey' })
          .expectStatus(200)
          .expectJsonLike({
            data: { firstName: 'Spidey', email: 'testuser@e2e.test' },
          });
      });

      it('should allow admin to update another user', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{otherId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ lastName: 'UpdatedByAdmin' })
          .expectStatus(200)
          .expectJsonLike({
            data: { lastName: 'UpdatedByAdmin' },
          });
      });

      it('should prevent an admin from deactivating themselves', async () => {
        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{adminId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ isActive: false })
          .expectStatus(400);
      });

      it('should allow admin to deactivate another user', async () => {
        await pactum
          .spec()
          .post('/auth/login')
          .withBody({
            email: createUserDto.email,
            password: createUserDto.password,
          })
          .expectStatus(200)
          .stores('createdUserAt', 'data.accessToken');

        await pactum
          .spec()
          .patch('/users/{id}')
          .withPathParams('id', '$S{createdUserId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ isActive: false })
          .expectStatus(200)
          .expectJsonLike({
            data: { isActive: false },
          });
      });

      it('should reject a deactivated user token', async () => {
        await pactum.spec().get('/users/me').withBearerToken('$S{createdUserAt}').expectStatus(401);
      });
    });

    describe('DELETE /users/:id', () => {
      it('should throw without a token', async () => {
        await pactum
          .spec()
          .delete('/users/{id}')
          .withPathParams('id', '$S{createdUserId}')
          .expectStatus(401);
      });

      it('should throw if a user deletes someone else', async () => {
        await pactum
          .spec()
          .delete('/users/{id}')
          .withPathParams('id', '$S{createdUserId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(403);
      });

      it('should throw if user does not exist', async () => {
        await pactum
          .spec()
          .delete('/users/{id}')
          .withPathParams('id', 'nonexistent-user-id')
          .withBearerToken('$S{adminAt}')
          .expectStatus(404);
      });

      it('should allow admin to delete another user', async () => {
        await pactum
          .spec()
          .delete('/users/{id}')
          .withPathParams('id', '$S{createdUserId}')
          .withBearerToken('$S{adminAt}')
          .expectStatus(204);
      });
    });
  });

  describe('Products', () => {
    const createProductDto = {
      name: 'E2E Widget',
      description: 'A test product',
      imageUrl: 'https://example.com/widget.jpg',
      get categoryId() {
        return e2eCategoryId;
      },
      variants: [
        {
          color: 'Black',
          size: 'M',
          sku: 'E2E-WGT-BLK-M',
          price: 19.99,
          stock: 10,
          imageUrl: 'https://example.com/widget-black.jpg',
        },
      ],
    };

    describe('POST /products', () => {
      it('should throw without a token', async () => {
        await pactum.spec().post('/products').withBody(createProductDto).expectStatus(401);
      });

      it('should throw if a non-admin creates a product', async () => {
        await pactum
          .spec()
          .post('/products')
          .withBearerToken('$S{userAt}')
          .withBody(createProductDto)
          .expectStatus(403);
      });

      it('should throw if form is empty', async () => {
        await pactum
          .spec()
          .post('/products')
          .withBearerToken('$S{adminAt}')
          .withBody({})
          .expectStatus(400);
      });

      it('should create a product', async () => {
        await pactum
          .spec()
          .post('/products')
          .withBearerToken('$S{adminAt}')
          .withBody(createProductDto)
          .expectStatus(201)
          .expectJsonLike({
            data: { name: createProductDto.name, price: 19.99 },
          })
          .stores('productId', 'data.id')
          .stores('variantId', 'data.variants[0].id');
      });
    });

    describe('GET /products', () => {
      it('should list products publicly', async () => {
        await pactum
          .spec()
          .get('/products')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              pagination: { page: 1 },
            },
          });
      });
    });

    describe('GET /products/:id', () => {
      it('should throw if product does not exist', async () => {
        await pactum.spec().get('/products/{id}').withPathParams('id', 'missing').expectStatus(404);
      });

      it('should return the product', async () => {
        await pactum
          .spec()
          .get('/products/{id}')
          .withPathParams('id', '$S{productId}')
          .expectStatus(200)
          .expectJsonLike({ data: { name: createProductDto.name } });
      });
    });

    describe('PATCH /products/:id', () => {
      it('should throw if a non-admin updates a product', async () => {
        await pactum
          .spec()
          .patch('/products/{id}')
          .withPathParams('id', '$S{productId}')
          .withBearerToken('$S{userAt}')
          .withBody({ name: 'Nope' })
          .expectStatus(403);
      });

      it('should allow admin to update a product', async () => {
        await pactum
          .spec()
          .patch('/products/{id}')
          .withPathParams('id', '$S{productId}')
          .withBearerToken('$S{adminAt}')
          .withBody({
            variants: [
              {
                id: '$S{variantId}',
                color: 'Black',
                size: 'M',
                sku: 'E2E-WGT-BLK-M',
                price: 24.99,
                stock: 20,
                imageUrl: 'https://example.com/widget-black.jpg',
              },
            ],
          })
          .expectStatus(200)
          .expectJsonLike({ data: { price: 24.99, stock: 20 } })
          .stores('variantId', 'data.variants[0].id');
      });
    });

    describe('POST /products/:id/variants', () => {
      const extraVariants = {
        variants: [
          { color: 'White', size: 'L', sku: 'E2E-HOST-WHT-L', price: 12, stock: 4 },
          { color: 'White', size: 'S', sku: 'E2E-HOST-WHT-S', price: 12, stock: 2 },
        ],
      };

      it('should throw without a token', async () => {
        await pactum
          .spec()
          .post('/products/{id}/variants')
          .withPathParams('id', '$S{productId}')
          .withBody(extraVariants)
          .expectStatus(401);
      });

      it('should throw if a cashier adds variants', async () => {
        await pactum
          .spec()
          .post('/products/{id}/variants')
          .withPathParams('id', '$S{productId}')
          .withBearerToken('$S{cashierAt}')
          .withBody(extraVariants)
          .expectStatus(403);
      });

      it('should add variants and keep the existing ones', async () => {
        await pactum
          .spec()
          .post('/products')
          .withBearerToken('$S{adminAt}')
          .withBody({
            name: 'E2E Variant Host',
            categoryId: e2eCategoryId,
            variants: [{ color: 'Black', size: 'M', sku: 'E2E-HOST-BLK-M', price: 10, stock: 8 }],
          })
          .expectStatus(201)
          .stores('variantHostId', 'data.id');

        await pactum
          .spec()
          .post('/products/{id}/variants')
          .withPathParams('id', '$S{variantHostId}')
          .withBearerToken('$S{managerAt}')
          .withBody(extraVariants)
          .expectStatus(201)
          .expectJsonLike({
            data: {
              variants: [
                { sku: 'E2E-HOST-BLK-M', stock: 8 },
                { sku: 'E2E-HOST-WHT-L' },
                { sku: 'E2E-HOST-WHT-S' },
              ],
            },
          });
      });

      it('should reject a colour and size that already exist', async () => {
        await pactum
          .spec()
          .post('/products/{id}/variants')
          .withPathParams('id', '$S{variantHostId}')
          .withBearerToken('$S{adminAt}')
          .withBody({
            variants: [{ color: 'white', size: 'L', sku: 'E2E-HOST-WHT-L-2', price: 12, stock: 1 }],
          })
          .expectStatus(409);
      });
    });

    describe('Catalogue filters and inventory', () => {
      it('should filter by category, size, colour and price', async () => {
        await pactum
          .spec()
          .get('/products')
          .withQueryParams({
            search: 'E2E Widget',
            categoryId: e2eCategoryId,
            size: 'M',
            color: 'Black',
            minPrice: 24,
            maxPrice: 26,
          })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ name: 'E2E Widget' }],
              pagination: { total: 1 },
            },
          });
      });

      it('should return no products for an unmatched colour', async () => {
        await pactum
          .spec()
          .get('/products')
          .withQueryParams({ search: 'E2E Widget', color: 'NoSuchColour' })
          .expectStatus(200)
          .expectJsonLike({
            data: { pagination: { total: 0 } },
          });
      });

      it('should return public facets', async () => {
        await pactum
          .spec()
          .get('/products/facets')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              lowStockThreshold: 5,
            },
          });
      });

      it('should deny a customer from viewing inventory', async () => {
        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{userAt}')
          .expectStatus(403);
      });

      it('should list inventory for staff', async () => {
        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 20 }],
            },
          });
      });

      it('should reject a stock change that would go negative', async () => {
        await pactum
          .spec()
          .patch('/products/variants/{variantId}/stock')
          .withPathParams('variantId', '$S{variantId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ delta: -1000 })
          .expectStatus(400);
      });

      it('should adjust stock atomically and flag low stock', async () => {
        await pactum
          .spec()
          .patch('/products/variants/{variantId}/stock')
          .withPathParams('variantId', '$S{variantId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ quantity: 3 })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              isLowStock: true,
              variants: [{ stock: 3, isLowStock: true }],
            },
          });

        await pactum
          .spec()
          .patch('/products/variants/{variantId}/stock')
          .withPathParams('variantId', '$S{variantId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ quantity: 20 })
          .expectStatus(200)
          .expectJsonLike({
            data: { stock: 20, isLowStock: false },
          });
      });
    });
  });

  describe('Categories', () => {
    it('should list categories publicly', async () => {
      await pactum.spec().get('/categories').expectStatus(200);
    });

    it('should deny a customer from creating a category', async () => {
      await pactum
        .spec()
        .post('/categories')
        .withBearerToken('$S{userAt}')
        .withBody({ name: 'E2E Forbidden' })
        .expectStatus(403);
    });

    it('should allow admin to create and update a category', async () => {
      await pactum
        .spec()
        .post('/categories')
        .withBearerToken('$S{adminAt}')
        .withBody({ name: 'E2E Extra Category', description: 'Staff managed' })
        .expectStatus(201)
        .expectJsonLike({ data: { name: 'E2E Extra Category' } })
        .stores('extraCategoryId', 'data.id');

      await pactum
        .spec()
        .patch('/categories/{id}')
        .withPathParams('id', '$S{extraCategoryId}')
        .withBearerToken('$S{adminAt}')
        .withBody({ description: 'Updated' })
        .expectStatus(200)
        .expectJsonLike({ data: { description: 'Updated' } });
    });
  });

  describe('Cart', () => {
    describe('GET /cart', () => {
      it('should return a guest cart without a token', async () => {
        await pactum
          .spec()
          .get('/cart')
          .withHeaders('X-Guest-Token', 'e2e-guest-empty')
          .expectStatus(200)
          .expectJsonLike({ data: { itemCount: 0, subtotal: 0 } });
      });

      it('should return an empty cart', async () => {
        await pactum
          .spec()
          .get('/cart')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({ data: { itemCount: 0, subtotal: 0 } });
      });
    });

    describe('POST /cart/items', () => {
      it('should throw if form is empty', async () => {
        await pactum
          .spec()
          .post('/cart/items')
          .withBearerToken('$S{userAt}')
          .withBody({})
          .expectStatus(400);
      });

      it('should add an item to the cart', async () => {
        await pactum
          .spec()
          .post('/cart/items')
          .withBearerToken('$S{userAt}')
          .withBody({ variantId: '$S{variantId}', quantity: 2 })
          .expectStatus(201)
          .expectJsonLike({ data: { itemCount: 2 } });
      });
    });

    describe('PATCH /cart/items/:variantId', () => {
      it('should update item quantity', async () => {
        await pactum
          .spec()
          .patch('/cart/items/{variantId}')
          .withPathParams('variantId', '$S{variantId}')
          .withBearerToken('$S{userAt}')
          .withBody({ quantity: 3 })
          .expectStatus(200)
          .expectJsonLike({ data: { itemCount: 3 } });
      });
    });
  });

  describe('Orders', () => {
    const checkoutDto = {
      shippingName: 'Peter Parker',
      shippingAddress: '20 Ingram Street',
      shippingCity: 'New York',
      shippingPhone: '555-0100',
    };

    describe('POST /orders', () => {
      it('should throw without a token', async () => {
        await pactum.spec().post('/orders').withBody(checkoutDto).expectStatus(401);
      });

      it('should throw if form is empty', async () => {
        await pactum
          .spec()
          .post('/orders')
          .withBearerToken('$S{userAt}')
          .withBody({})
          .expectStatus(400);
      });

      it('should checkout the cart', async () => {
        await pactum
          .spec()
          .post('/orders')
          .withBearerToken('$S{userAt}')
          .withBody(checkoutDto)
          .expectStatus(201)
          .expectJsonLike({
            data: {
              status: 'PENDING',
              paymentStatus: 'UNPAID',
              stockHeld: true,
              totalAmount: 74.97,
              shippingCity: checkoutDto.shippingCity,
              allowedNextStatuses: ['CONFIRMED', 'CANCELLED'],
            },
          })
          .stores('orderId', 'data.id');
      });

      it('should leave the cart empty after checkout', async () => {
        await pactum
          .spec()
          .get('/cart')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({ data: { itemCount: 0 } });
      });

      it('should hold stock at checkout without marking the order paid', async () => {
        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 17 }],
            },
          });
      });
    });

    describe('GET /orders', () => {
      it('should return the user orders', async () => {
        await pactum
          .spec()
          .get('/orders')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              pagination: { page: 1 },
            },
          });
      });
    });

    describe('GET /orders/:id', () => {
      it('should throw if another user views the order', async () => {
        await pactum
          .spec()
          .get('/orders/{id}')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{otherAt}')
          .expectStatus(403);
      });

      it('should return the order for the owner', async () => {
        await pactum
          .spec()
          .get('/orders/{id}')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({ data: { id: '$S{orderId}' } });
      });
    });

    describe('PATCH /orders/:id/status', () => {
      it('should throw if a non-admin updates status', async () => {
        await pactum
          .spec()
          .patch('/orders/{id}/status')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{userAt}')
          .withBody({ status: 'CONFIRMED' })
          .expectStatus(403);
      });

      it('should reject an invalid status jump and keep the existing status', async () => {
        await pactum
          .spec()
          .patch('/orders/{id}/status')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ status: 'SHIPPED' })
          .expectStatus(400);

        await pactum
          .spec()
          .get('/orders/{id}')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({ data: { status: 'PENDING' } });
      });

      it('should allow admin to confirm then fulfil', async () => {
        await pactum
          .spec()
          .patch('/orders/{id}/status')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ status: 'CONFIRMED' })
          .expectStatus(200)
          .expectJsonLike({ data: { status: 'CONFIRMED' } });

        await pactum
          .spec()
          .patch('/orders/{id}/status')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ status: 'SHIPPED' })
          .expectStatus(400);

        await pactum
          .spec()
          .patch('/orders/{id}/status')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{adminAt}')
          .withBody({ status: 'FULFILLED' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              status: 'FULFILLED',
              paymentStatus: 'UNPAID',
              allowedNextStatuses: ['SHIPPED', 'DELIVERED', 'CANCELLED'],
            },
          });
      });
    });

    describe('POST /orders/:id/refund', () => {
      it('should reject a refund on an unpaid order', async () => {
        await pactum
          .spec()
          .post('/orders/{id}/refund')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{adminAt}')
          .withBody({})
          .expectStatus(400);
      });

      it('should deny a cashier from recording a refund', async () => {
        await pactum
          .spec()
          .post('/orders/{id}/refund')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{cashierAt}')
          .withBody({})
          .expectStatus(403);
      });
    });

    describe('POST /orders/:id/cancel', () => {
      it('should let the customer cancel a new unpaid order and restore stock', async () => {
        await pactum
          .spec()
          .post('/cart/items')
          .withBearerToken('$S{userAt}')
          .withBody({ variantId: '$S{variantId}', quantity: 2 })
          .expectStatus(201);

        await pactum
          .spec()
          .post('/orders')
          .withBearerToken('$S{userAt}')
          .withBody(checkoutDto)
          .expectStatus(201)
          .stores('cancelOrderId', 'data.id');

        await pactum
          .spec()
          .post('/orders/{id}/cancel')
          .withPathParams('id', '$S{cancelOrderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              status: 'CANCELLED',
              paymentStatus: 'UNPAID',
              stockHeld: false,
            },
          });

        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 17 }],
            },
          });
      });

      it('should keep original items after cancel', async () => {
        await pactum
          .spec()
          .get('/orders/{id}')
          .withPathParams('id', '$S{cancelOrderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              status: 'CANCELLED',
              items: [{ quantity: 2 }],
            },
          });
      });

      it('should not let the customer cancel a fulfilled order', async () => {
        await pactum
          .spec()
          .post('/orders/{id}/cancel')
          .withPathParams('id', '$S{orderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(403);
      });
    });

    describe('paid refund record', () => {
      it('should record a refund without changing fulfilment status', async () => {
        const fulfilled = await prisma.order.findFirstOrThrow({
          where: { status: 'FULFILLED', user: { email: 'testuser@e2e.test' } },
        });
        await prisma.order.update({
          where: { id: fulfilled.id },
          data: { paymentStatus: PaymentStatus.PAID },
        });

        await pactum
          .spec()
          .post('/orders/{id}/refund')
          .withPathParams('id', fulfilled.id)
          .withBearerToken('$S{adminAt}')
          .withBody({ note: 'Customer returned the item' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              status: 'FULFILLED',
              paymentStatus: 'REFUNDED',
              stockHeld: false,
            },
          });

        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 20 }],
            },
          });
      });
    });

    describe('Paystack', () => {
      it('should reject another customer starting payment', async () => {
        await pactum
          .spec()
          .post('/cart/items')
          .withBearerToken('$S{userAt}')
          .withBody({ variantId: '$S{variantId}', quantity: 2 })
          .expectStatus(201);

        await pactum
          .spec()
          .post('/orders')
          .withBearerToken('$S{userAt}')
          .withBody(checkoutDto)
          .expectStatus(201)
          .stores('payOrderId', 'data.id');

        await pactum
          .spec()
          .post('/orders/{id}/pay')
          .withPathParams('id', '$S{payOrderId}')
          .withBearerToken('$S{otherAt}')
          .expectStatus(403);
      });

      it('should initialize Paystack from the server total', async () => {
        await pactum
          .spec()
          .post('/orders/{id}/pay')
          .withPathParams('id', '$S{payOrderId}')
          .withBearerToken('$S{userAt}')
          .expectStatus(200)
          .expectJsonLike({
            data: {
              authorizationUrl: 'https://checkout.paystack.com/e2e',
              order: { paymentStatus: 'UNPAID', status: 'PENDING' },
            },
          })
          .stores('payReference', 'data.reference');
      });

      it('should keep the order unpaid when Paystack does not confirm', async () => {
        const attempt = await prisma.paymentAttempt.findFirstOrThrow({
          where: { order: { user: { email: 'testuser@e2e.test' } } },
          orderBy: { createdAt: 'desc' },
        });
        paystackOutcomes.set(attempt.reference, 'abandoned');

        await pactum
          .spec()
          .post('/payments/verify')
          .withBearerToken('$S{userAt}')
          .withBody({ reference: attempt.reference })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              paymentStatus: 'UNPAID',
              status: 'PENDING',
            },
          });
      });

      it('should mark paid only after Paystack verify and keep stock held', async () => {
        const attempt = await prisma.paymentAttempt.findFirstOrThrow({
          where: { order: { user: { email: 'testuser@e2e.test' } } },
          orderBy: { createdAt: 'desc' },
        });
        paystackOutcomes.set(attempt.reference, 'success');
        const mailer = app.get(MailerService);
        mailer.lastReceiptEmail = null;
        mailer.lastReceiptOrderId = null;

        await pactum
          .spec()
          .post('/payments/verify')
          .withBearerToken('$S{userAt}')
          .withBody({ reference: attempt.reference })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              paymentStatus: 'PAID',
              status: 'CONFIRMED',
              stockHeld: true,
            },
          });

        if (mailer.lastReceiptEmail !== 'testuser@e2e.test') {
          throw new Error('Expected a receipt email for the paying customer');
        }
        if (mailer.lastReceiptOrderId !== attempt.orderId) {
          throw new Error('Expected the receipt to reference the paid order');
        }

        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 18 }],
            },
          });
      });

      it('should treat a second verify as idempotent', async () => {
        const mailer = app.get(MailerService);
        const previousReceiptOrderId = mailer.lastReceiptOrderId;
        mailer.lastReceiptEmail = null;
        mailer.lastReceiptOrderId = null;

        await pactum
          .spec()
          .post('/payments/verify')
          .withBearerToken('$S{userAt}')
          .withBody({ reference: '$S{payReference}' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              paymentStatus: 'PAID',
              status: 'CONFIRMED',
            },
          });

        if (mailer.lastReceiptEmail || mailer.lastReceiptOrderId) {
          throw new Error('Idempotent verify must not send another receipt email');
        }
        if (!previousReceiptOrderId) {
          throw new Error('Expected the first verify to have captured a receipt');
        }
      });

      it('should reject a webhook with a bad signature', async () => {
        await pactum
          .spec()
          .post('/payments/webhook')
          .withHeaders({ 'x-paystack-signature': 'deadbeef' })
          .withBody({ event: 'charge.success', data: { reference: 'nope' } })
          .expectStatus(401);
      });

      it('should accept a signed webhook without changing paid state twice', async () => {
        const attempt = await prisma.paymentAttempt.findFirstOrThrow({
          where: { order: { user: { email: 'testuser@e2e.test' } } },
          orderBy: { createdAt: 'desc' },
        });
        const payload = JSON.stringify({
          event: 'charge.success',
          data: {
            reference: attempt.reference,
            status: 'success',
            amount: attempt.amountMinor,
            currency: attempt.currency,
            id: 2002,
            channel: 'mobile_money',
          },
        });
        const signature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY ?? '')
          .update(payload)
          .digest('hex');

        const webhookRes = await fetch(`${apiBase}/payments/webhook`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paystack-signature': signature,
          },
          body: payload,
        });
        if (webhookRes.status !== 200) {
          throw new Error(`Webhook returned ${webhookRes.status}: ${await webhookRes.text()}`);
        }

        await pactum
          .spec()
          .get('/products/inventory')
          .withBearerToken('$S{adminAt}')
          .withQueryParams({ search: 'E2E-WGT-BLK-M' })
          .expectStatus(200)
          .expectJsonLike({
            data: {
              items: [{ sku: 'E2E-WGT-BLK-M', stock: 18 }],
            },
          });
      });
    });
  });

  describe('POS', () => {
    const posSale = {
      items: [{ variantId: '$S{variantId}', quantity: 1 }],
      paymentMethod: 'CASH',
      customerName: 'Walk-in Ama',
    };

    it('should throw without a token', async () => {
      await pactum.spec().post('/pos/sales').withBody(posSale).expectStatus(401);
    });

    it('should deny a customer recording a POS sale', async () => {
      await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{userAt}')
        .withBody(posSale)
        .expectStatus(403);
    });

    it('should reject an unsupported POS payment method', async () => {
      await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{cashierAt}')
        .withBody({
          items: [{ variantId: '$S{variantId}', quantity: 1 }],
          paymentMethod: 'PAYSTACK',
        })
        .expectStatus(400);
    });

    it('should record a cash sale, mark it delivered, and decrement stock', async () => {
      const before = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-WGT-BLK-M' },
      });

      await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{cashierAt}')
        .withBody(posSale)
        .expectStatus(201)
        .expectJsonLike({
          data: {
            channel: 'POS',
            status: 'DELIVERED',
            paymentStatus: 'PAID',
            stockHeld: false,
            shippingName: 'Walk-in Ama',
            shippingCity: 'In-store',
          },
        })
        .stores('posOrderId', 'data.id');

      const after = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-WGT-BLK-M' },
      });
      if (after.stock !== before.stock - 1) {
        throw new Error(`Expected POS stock ${before.stock - 1}, got ${after.stock}`);
      }
    });

    it('should reject a POS sale when stock is insufficient', async () => {
      await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{cashierAt}')
        .withBody({
          items: [{ variantId: '$S{variantId}', quantity: 999 }],
          paymentMethod: 'CARD',
        })
        .expectStatus(409);
    });
  });

  describe('Reports', () => {
    it('should throw without a token', async () => {
      await pactum.spec().get('/reports/overview').expectStatus(401);
    });

    it('should deny a customer reading reports', async () => {
      await pactum.spec().get('/reports/overview').withBearerToken('$S{userAt}').expectStatus(403);
    });

    it('should deny a cashier reading reports', async () => {
      await pactum.spec().get('/reports/sales').withBearerToken('$S{cashierAt}').expectStatus(403);
    });

    it('should return an overview for admin', async () => {
      await pactum
        .spec()
        .get('/reports/overview')
        .withBearerToken('$S{adminAt}')
        .expectStatus(200)
        .expectJsonLike({
          data: {
            posSalesToday: 1,
          },
        });
    });

    it('should return sales, stock, and customer reports for a manager', async () => {
      await pactum
        .spec()
        .get('/reports/sales')
        .withBearerToken('$S{managerAt}')
        .withQueryParams({ period: 'daily' })
        .expectStatus(200)
        .expectJsonLike({
          data: {
            period: 'daily',
          },
        });

      await pactum
        .spec()
        .get('/reports/stock')
        .withBearerToken('$S{managerAt}')
        .expectStatus(200)
        .expectJsonLike({
          data: {
            lowStockThreshold: 5,
          },
        });

      await pactum
        .spec()
        .get('/reports/customers')
        .withBearerToken('$S{managerAt}')
        .expectStatus(200);
    });
  });

  describe('Acceptance (AT-008, AT-009, AT-014)', () => {
    const checkoutDto = {
      shippingName: 'Acceptance Buyer',
      shippingAddress: '1 Market Street',
      shippingCity: 'Accra',
    };

    it('AT-009 should reject a client-supplied order total and price from live stock', async () => {
      await pactum
        .spec()
        .post('/cart/items')
        .withBearerToken('$S{otherAt}')
        .withBody({ variantId: '$S{variantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{otherAt}')
        .withBody({ ...checkoutDto, totalAmount: 0.01 })
        .expectStatus(400);

      const variant = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-WGT-BLK-M' },
      });

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{otherAt}')
        .withBody(checkoutDto)
        .expectStatus(201)
        .expectJsonLike({
          data: {
            paymentStatus: 'UNPAID',
            totalAmount: Number(variant.price),
          },
        })
        .stores('acceptanceOrderId', 'data.id');
    });

    it('AT-008 should reject checkout when held stock is no longer available', async () => {
      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Scarce Shirt',
          categoryId: e2eCategoryId,
          variants: [
            {
              color: 'Red',
              size: 'S',
              sku: 'E2E-SCARCE-RED-S',
              price: 12.5,
              stock: 1,
            },
          ],
        })
        .expectStatus(201)
        .stores('scarceProductId', 'data.id')
        .stores('scarceVariantId', 'data.variants[0].id');

      await pactum
        .spec()
        .post('/cart/items')
        .withBearerToken('$S{managerAt}')
        .withBody({ variantId: '$S{scarceVariantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .patch('/products/variants/{variantId}/stock')
        .withPathParams('variantId', '$S{scarceVariantId}')
        .withBearerToken('$S{adminAt}')
        .withBody({ quantity: 0 })
        .expectStatus(200);

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{managerAt}')
        .withBody(checkoutDto)
        .expectStatus(400);
    });

    it('AT-014 should prevent two sales from taking the last unit', async () => {
      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Last Unit',
          categoryId: e2eCategoryId,
          variants: [
            {
              color: 'Blue',
              size: 'M',
              sku: 'E2E-LAST-BLU-M',
              price: 15,
              stock: 1,
            },
          ],
        })
        .expectStatus(201);

      const lastUnit = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-LAST-BLU-M' },
      });
      const variantId = lastUnit.id;
      const sale = {
        items: [{ variantId, quantity: 1 }],
        paymentMethod: 'CASH',
      };
      const [first, second] = await Promise.all([
        pactum.spec().post('/pos/sales').withBearerToken('$S{cashierAt}').withBody(sale),
        pactum.spec().post('/pos/sales').withBearerToken('$S{adminAt}').withBody(sale),
      ]);

      const statuses = [first.statusCode, second.statusCode].sort();
      if (statuses[0] !== 201 || statuses[1] !== 409) {
        throw new Error(`Expected one 201 and one 409, got ${statuses.join(',')}`);
      }

      const leftover = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-LAST-BLU-M' },
      });
      if (leftover.stock !== 0) {
        throw new Error(`Expected last-unit stock 0, got ${leftover.stock}`);
      }
    });
  });

  describe('Phases 6-12', () => {
    it('should always return 200 for forgot-password and store a hashed token', async () => {
      await pactum
        .spec()
        .post('/auth/forgot-password')
        .withBody({ email: 'nobody-unknown@e2e.test' })
        .expectStatus(200);

      await pactum
        .spec()
        .post('/auth/forgot-password')
        .withBody({ email: 'testuser@e2e.test' })
        .expectStatus(200);

      const row = await prisma.passwordResetToken.findFirst({
        where: { user: { email: 'testuser@e2e.test' } },
      });
      if (!row) throw new Error('Expected a password reset token row');

      const mailer = app.get(MailerService);
      if (!mailer.lastResetToken) throw new Error('Expected a captured reset token');

      await pactum
        .spec()
        .post('/auth/reset-password')
        .withBody({ token: mailer.lastResetToken, password: 'IamSpiderMan!2' })
        .expectStatus(200);

      await pactum
        .spec()
        .post('/auth/login')
        .withBody({ email: 'testuser@e2e.test', password: 'IamSpiderMan!2' })
        .expectStatus(200)
        .stores('userAt', 'data.accessToken');
    });

    it('should apply delivery and tax from store settings', async () => {
      await pactum
        .spec()
        .patch('/settings')
        .withBearerToken('$S{adminAt}')
        .withBody({ deliveryFee: 10, taxPercent: 10, vatPercent: 0 })
        .expectStatus(200);

      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Delivery Tee',
          categoryId: e2eCategoryId,
          variants: [{ color: 'White', size: 'M', sku: 'E2E-DEL-WHT-M', price: 20, stock: 5 }],
        })
        .expectStatus(201)
        .stores('feeVariantId', 'data.variants[0].id');

      await pactum
        .spec()
        .post('/cart/items')
        .withBearerToken('$S{otherAt}')
        .withBody({ variantId: '$S{feeVariantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{otherAt}')
        .withBody({
          shippingName: 'Fee Buyer',
          shippingAddress: '1 Tax Street',
          shippingCity: 'Accra',
        })
        .expectStatus(201)
        .expectJsonLike({
          data: { subtotal: 20, deliveryFee: 10, taxAmount: 2, totalAmount: 32 },
        });

      await pactum
        .spec()
        .patch('/settings')
        .withBearerToken('$S{adminAt}')
        .withBody({ deliveryFee: 0, taxPercent: 0, vatPercent: 0 })
        .expectStatus(200);
    });

    it('should checkout a guest cart and create a customer', async () => {
      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Guest Hat',
          categoryId: e2eCategoryId,
          variants: [{ color: 'Black', size: 'M', sku: 'E2E-GST-BLK-M', price: 18, stock: 4 }],
        })
        .expectStatus(201)
        .stores('guestVariantId', 'data.variants[0].id')
        .stores('guestProductId', 'data.id');

      await pactum
        .spec()
        .post('/cart/items')
        .withHeaders('X-Guest-Token', 'e2e-guest-checkout')
        .withBody({ variantId: '$S{guestVariantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/orders/guest')
        .withHeaders('X-Guest-Token', 'e2e-guest-checkout')
        .withBody({
          email: 'guestshopper@e2e.test',
          firstName: 'Guest',
          lastName: 'Shopper',
          shippingName: 'Guest Shopper',
          shippingAddress: '9 Guest Lane',
          shippingCity: 'Kumasi',
        })
        .expectStatus(201)
        .expectJsonLike({
          data: {
            user: { email: 'guestshopper@e2e.test', role: 'CUSTOMER' },
            order: { paymentStatus: 'UNPAID', shippingCity: 'Kumasi' },
          },
        })
        .stores('guestAt', 'data.accessToken')
        .stores('guestOrderId', 'data.order.id');
    });

    it('should ignore an unapproved promo and apply an approved one after subtotal', async () => {
      await pactum
        .spec()
        .post('/promos')
        .withBearerToken('$S{managerAt}')
        .withBody({ code: 'WAIT10', type: 'PERCENT', value: 10 })
        .expectStatus(201)
        .expectJsonLike({ data: { status: 'PENDING', code: 'WAIT10' } })
        .stores('pendingPromoId', 'data.id');

      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Promo Shirt',
          categoryId: e2eCategoryId,
          variants: [{ color: 'Green', size: 'L', sku: 'E2E-PRO-GRN-L', price: 50, stock: 4 }],
        })
        .expectStatus(201)
        .stores('promoVariantId', 'data.variants[0].id')
        .stores('promoProductId', 'data.id');

      await pactum
        .spec()
        .post('/cart/items')
        .withBearerToken('$S{otherAt}')
        .withBody({ variantId: '$S{promoVariantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{otherAt}')
        .withBody({
          shippingName: 'Promo Buyer',
          shippingAddress: '2 Promo Ave',
          shippingCity: 'Accra',
          promoCode: 'WAIT10',
        })
        .expectStatus(201)
        .expectJsonLike({ data: { discountAmount: 0, totalAmount: 50, promoCode: null } });

      await pactum
        .spec()
        .post('/promos/{id}/approve')
        .withPathParams('id', '$S{pendingPromoId}')
        .withBearerToken('$S{adminAt}')
        .expectStatus(200)
        .expectJsonLike({ data: { status: 'APPROVED' } });

      await pactum
        .spec()
        .post('/cart/items')
        .withBearerToken('$S{otherAt}')
        .withBody({ variantId: '$S{promoVariantId}', quantity: 1 })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/orders')
        .withBearerToken('$S{otherAt}')
        .withBody({
          shippingName: 'Promo Buyer',
          shippingAddress: '2 Promo Ave',
          shippingCity: 'Accra',
          promoCode: 'WAIT10',
        })
        .expectStatus(201)
        .expectJsonLike({
          data: { subtotal: 50, discountAmount: 5, totalAmount: 45, promoCode: 'WAIT10' },
        })
        .stores('promoOrderId', 'data.id');
    });

    it('should gate reviews on a paid purchase and hide them for the public', async () => {
      await pactum
        .spec()
        .post('/wishlist')
        .withBearerToken('$S{userAt}')
        .withBody({ productId: '$S{promoProductId}' })
        .expectStatus(201);

      await pactum
        .spec()
        .post('/products/{id}/reviews')
        .withPathParams('id', '$S{promoProductId}')
        .withBearerToken('$S{userAt}')
        .withBody({ rating: 5, body: 'Too early' })
        .expectStatus(403);

      const promoOrder = await prisma.order.findFirst({ where: { promoCode: 'WAIT10' } });
      if (!promoOrder) throw new Error('Expected an order that used WAIT10');
      await prisma.order.update({
        where: { id: promoOrder.id },
        data: { paymentStatus: 'PAID' },
      });

      await pactum
        .spec()
        .post('/products/{id}/reviews')
        .withPathParams('id', '$S{promoProductId}')
        .withBearerToken('$S{otherAt}')
        .withBody({ rating: 4, body: 'Nice fit' })
        .expectStatus(201)
        .stores('reviewId', 'data.id');

      await pactum
        .spec()
        .get('/products/{id}/reviews')
        .withPathParams('id', '$S{promoProductId}')
        .expectStatus(200)
        .expectJsonLike({ data: [{ body: 'Nice fit' }] });

      await pactum
        .spec()
        .patch('/reviews/{id}/hide')
        .withPathParams('id', '$S{reviewId}')
        .withBearerToken('$S{adminAt}')
        .expectStatus(200);

      const hidden = await pactum
        .spec()
        .get('/products/{id}/reviews')
        .withPathParams('id', '$S{promoProductId}')
        .expectStatus(200);
      if ((hidden.body as { data: unknown[] }).data.length !== 0) {
        throw new Error('Expected hidden reviews to be omitted from the public list');
      }
    });

    it('should call Paystack refund for an online payment and stay record-only for POS', async () => {
      await pactum
        .spec()
        .post('/orders/{id}/pay')
        .withPathParams('id', '$S{guestOrderId}')
        .withBearerToken('$S{guestAt}')
        .expectStatus(200)
        .stores('guestPayRef', 'data.reference');

      await pactum
        .spec()
        .post('/payments/verify')
        .withBearerToken('$S{guestAt}')
        .withBody({ reference: '$S{guestPayRef}' })
        .expectStatus(200)
        .expectJsonLike({ data: { paymentStatus: 'PAID' } });

      const before = paystackRefunds.length;
      await pactum
        .spec()
        .post('/orders/{id}/refund')
        .withPathParams('id', '$S{guestOrderId}')
        .withBearerToken('$S{adminAt}')
        .expectStatus(200)
        .expectJsonLike({ data: { paymentStatus: 'REFUNDED' } });
      if (paystackRefunds.length !== before + 1) {
        throw new Error('Expected Paystack refund to be called once');
      }

      await pactum
        .spec()
        .post('/orders/{id}/refund')
        .withPathParams('id', '$S{posOrderId}')
        .withBearerToken('$S{adminAt}')
        .expectStatus(200)
        .expectJsonLike({ data: { paymentStatus: 'REFUNDED' } });
      if (paystackRefunds.length !== before + 1) {
        throw new Error('POS refund must stay record-only');
      }
    });

    it('AT-016 should replay the same clientSaleId without a second stock decrement', async () => {
      await pactum.spec().get('/pos/catalogue').withBearerToken('$S{cashierAt}').expectStatus(200);

      await pactum
        .spec()
        .post('/products')
        .withBearerToken('$S{adminAt}')
        .withBody({
          name: 'E2E Offline Replay',
          categoryId: e2eCategoryId,
          variants: [{ color: 'Grey', size: 'M', sku: 'E2E-OFF-GRY-M', price: 9, stock: 3 }],
        })
        .expectStatus(201);

      const variant = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-OFF-GRY-M' },
      });
      const sale = {
        items: [{ variantId: variant.id, quantity: 1 }],
        paymentMethod: 'CASH',
        clientSaleId: 'e2e-client-sale-1',
      };

      const first = await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{cashierAt}')
        .withBody(sale)
        .expectStatus(201);
      const replay = await pactum
        .spec()
        .post('/pos/sales')
        .withBearerToken('$S{cashierAt}')
        .withBody(sale)
        .expectStatus(201);

      if (first.body.data.id !== replay.body.data.id) {
        throw new Error('Expected idempotent POS replay to return the same order');
      }
      const after = await prisma.productVariant.findFirstOrThrow({
        where: { sku: 'E2E-OFF-GRY-M' },
      });
      if (after.stock !== 2) {
        throw new Error(`Expected stock 2 after replay, got ${after.stock}`);
      }
    });
  });

  describe('Admin product cleanup', () => {
    it('should allow admin to delete a product', async () => {
      await pactum
        .spec()
        .delete('/products/{id}')
        .withPathParams('id', '$S{productId}')
        .withBearerToken('$S{adminAt}')
        .expectStatus(204);
    });
  });
});
