import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  OrderEventType,
  OrderStatus,
  PaymentStatus,
  Role,
} from '@prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const SEED_PASSWORD = 'Password1!';

type SeedVariant = {
  color?: string;
  size?: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  imageUrl?: string;
  sku: string;
};

type SeedProduct = {
  name: string;
  description: string;
  category: string;
  imageUrl?: string;
  variants: SeedVariant[];
};

const catalog: SeedProduct[] = [
  {
    name: 'Essential Tee',
    category: 'Casual',
    description:
      'Soft midweight cotton tee with a clean crew neck and relaxed fit.',
    imageUrl:
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&q=80',
    variants: [
      {
        color: 'White',
        size: 'S',
        price: 29.99,
        stock: 20,
        imageUrl:
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&q=80',
        sku: 'TEE-WHT-S',
      },
      {
        color: 'White',
        size: 'M',
        price: 29.99,
        stock: 28,
        imageUrl:
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&q=80',
        sku: 'TEE-WHT-M',
      },
      {
        color: 'White',
        size: 'L',
        price: 29.99,
        stock: 18,
        imageUrl:
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&q=80',
        sku: 'TEE-WHT-L',
      },
      {
        color: 'Black',
        size: 'S',
        price: 32.99,
        stock: 16,
        imageUrl:
          'https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=800&q=80',
        sku: 'TEE-BLK-S',
      },
      {
        color: 'Black',
        size: 'M',
        price: 32.99,
        stock: 22,
        imageUrl:
          'https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=800&q=80',
        sku: 'TEE-BLK-M',
      },
      {
        color: 'Black',
        size: 'L',
        price: 32.99,
        stock: 14,
        imageUrl:
          'https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=800&q=80',
        sku: 'TEE-BLK-L',
      },
      {
        color: 'Navy',
        size: 'M',
        price: 34.99,
        stock: 12,
        imageUrl:
          'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=800&q=80',
        sku: 'TEE-NVY-M',
      },
      {
        color: 'Navy',
        size: 'L',
        price: 34.99,
        stock: 10,
        imageUrl:
          'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=800&q=80',
        sku: 'TEE-NVY-L',
      },
    ],
  },
  {
    name: 'Oversized Hoodie',
    category: 'Casual',
    description:
      'Heavy fleece hoodie with dropped shoulders and a roomy kangaroo pocket.',
    imageUrl:
      'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800&q=80',
    variants: [
      {
        color: 'Charcoal',
        size: 'M',
        price: 69.99,
        compareAtPrice: 89.99,
        stock: 15,
        imageUrl:
          'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800&q=80',
        sku: 'HD-CHR-M',
      },
      {
        color: 'Charcoal',
        size: 'L',
        price: 69.99,
        stock: 12,
        imageUrl:
          'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800&q=80',
        sku: 'HD-CHR-L',
      },
      {
        color: 'Sand',
        size: 'M',
        price: 74.99,
        stock: 10,
        imageUrl:
          'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=800&q=80',
        sku: 'HD-SND-M',
      },
      {
        color: 'Sand',
        size: 'L',
        price: 74.99,
        stock: 8,
        imageUrl:
          'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?w=800&q=80',
        sku: 'HD-SND-L',
      },
      {
        color: 'Forest',
        size: 'L',
        price: 79.99,
        stock: 6,
        imageUrl:
          'https://images.unsplash.com/photo-1578587018452-892bacefd3f2?w=800&q=80',
        sku: 'HD-FOR-L',
      },
    ],
  },
  {
    name: 'Straight Denim',
    category: 'Casual',
    description:
      'Classic indigo denim with a straight leg and soft break-in wash.',
    imageUrl:
      'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&q=80',
    variants: [
      {
        color: 'Indigo',
        size: '30',
        price: 89.99,
        compareAtPrice: 119.99,
        stock: 10,
        imageUrl:
          'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&q=80',
        sku: 'DN-IND-30',
      },
      {
        color: 'Indigo',
        size: '32',
        price: 89.99,
        compareAtPrice: 119.99,
        stock: 14,
        imageUrl:
          'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&q=80',
        sku: 'DN-IND-32',
      },
      {
        color: 'Indigo',
        size: '34',
        price: 89.99,
        compareAtPrice: 119.99,
        stock: 11,
        imageUrl:
          'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&q=80',
        sku: 'DN-IND-34',
      },
      {
        color: 'Black',
        size: '32',
        price: 94.99,
        stock: 9,
        imageUrl:
          'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=800&q=80',
        sku: 'DN-BLK-32',
      },
      {
        color: 'Black',
        size: '34',
        price: 94.99,
        stock: 7,
        imageUrl:
          'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=800&q=80',
        sku: 'DN-BLK-34',
      },
    ],
  },
  {
    name: 'Linen Shirt',
    category: 'Casual',
    description:
      'Breathable linen button-up for warm days - light, textured, easy.',
    imageUrl:
      'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800&q=80',
    variants: [
      {
        color: 'Natural',
        size: 'M',
        price: 59.99,
        stock: 18,
        imageUrl:
          'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800&q=80',
        sku: 'LN-NAT-M',
      },
      {
        color: 'Natural',
        size: 'L',
        price: 59.99,
        stock: 15,
        imageUrl:
          'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800&q=80',
        sku: 'LN-NAT-L',
      },
      {
        color: 'Sky',
        size: 'M',
        price: 64.99,
        stock: 12,
        imageUrl:
          'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=800&q=80',
        sku: 'LN-SKY-M',
      },
      {
        color: 'Sky',
        size: 'L',
        price: 64.99,
        stock: 10,
        imageUrl:
          'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=800&q=80',
        sku: 'LN-SKY-L',
      },
    ],
  },
  {
    name: 'Wool Overcoat',
    category: 'Formal',
    description:
      'Tailored wool blend coat with a clean silhouette and deep pockets.',
    imageUrl:
      'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&q=80',
    variants: [
      {
        color: 'Camel',
        size: 'M',
        price: 249.99,
        stock: 4,
        imageUrl:
          'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&q=80',
        sku: 'CT-CML-M',
      },
      {
        color: 'Camel',
        size: 'L',
        price: 249.99,
        stock: 3,
        imageUrl:
          'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=800&q=80',
        sku: 'CT-CML-L',
      },
      {
        color: 'Charcoal',
        size: 'M',
        price: 269.99,
        stock: 3,
        imageUrl:
          'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800&q=80',
        sku: 'CT-CHR-M',
      },
      {
        color: 'Charcoal',
        size: 'L',
        price: 269.99,
        stock: 2,
        imageUrl:
          'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800&q=80',
        sku: 'CT-CHR-L',
      },
    ],
  },
  {
    name: 'Trail Runner',
    category: 'Accessories',
    description:
      'Lightweight everyday sneaker with cushioned sole and minimal upper.',
    imageUrl:
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80',
    variants: [
      {
        color: 'Red',
        size: '42',
        price: 119.99,
        compareAtPrice: 159.99,
        stock: 8,
        imageUrl:
          'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80',
        sku: 'SN-RED-42',
      },
      {
        color: 'Red',
        size: '43',
        price: 119.99,
        stock: 6,
        imageUrl:
          'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80',
        sku: 'SN-RED-43',
      },
      {
        color: 'White',
        size: '42',
        price: 129.99,
        stock: 7,
        imageUrl:
          'https://images.unsplash.com/photo-1460353581641-37baddab0fa2?w=800&q=80',
        sku: 'SN-WHT-42',
      },
      {
        color: 'White',
        size: '43',
        price: 129.99,
        stock: 5,
        imageUrl:
          'https://images.unsplash.com/photo-1460353581641-37baddab0fa2?w=800&q=80',
        sku: 'SN-WHT-43',
      },
      {
        color: 'Black',
        size: '42',
        price: 124.99,
        stock: 0,
        imageUrl:
          'https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=800&q=80',
        sku: 'SN-BLK-42',
      },
    ],
  },
  {
    name: 'Canvas Tote',
    category: 'Accessories',
    description:
      'Structured canvas tote with reinforced straps and an interior pocket.',
    imageUrl:
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80',
    variants: [
      {
        color: 'Natural',
        price: 39.99,
        compareAtPrice: 54.99,
        stock: 30,
        imageUrl:
          'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80',
        sku: 'TOTE-NAT',
      },
      {
        color: 'Black',
        price: 42.99,
        stock: 22,
        imageUrl:
          'https://images.unsplash.com/photo-1544816155-12df9643f363?w=800&q=80',
        sku: 'TOTE-BLK',
      },
      {
        color: 'Olive',
        price: 44.99,
        stock: 18,
        imageUrl:
          'https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?w=800&q=80',
        sku: 'TOTE-OLV',
      },
    ],
  },
  {
    name: 'Utility Jacket',
    category: 'Casual',
    description:
      'Washed cotton utility jacket with metal hardware and multiple pockets.',
    imageUrl:
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&q=80',
    variants: [
      {
        color: 'Khaki',
        size: 'M',
        price: 129.99,
        stock: 0,
        imageUrl:
          'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&q=80',
        sku: 'UJ-KHK-M',
      },
      {
        color: 'Khaki',
        size: 'L',
        price: 129.99,
        stock: 0,
        imageUrl:
          'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&q=80',
        sku: 'UJ-KHK-L',
      },
    ],
  },
];

async function main() {
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@mkstore.com' },
    update: {
      password: passwordHash,
      firstName: 'Ada',
      lastName: 'Admin',
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      email: 'admin@mkstore.com',
      password: passwordHash,
      firstName: 'Ada',
      lastName: 'Admin',
      role: Role.ADMIN,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@mkstore.com' },
    update: {
      password: passwordHash,
      firstName: 'Maya',
      lastName: 'Mensah',
      role: Role.SALES_MANAGER,
      isActive: true,
    },
    create: {
      email: 'manager@mkstore.com',
      password: passwordHash,
      firstName: 'Maya',
      lastName: 'Mensah',
      role: Role.SALES_MANAGER,
    },
  });

  const cashier = await prisma.user.upsert({
    where: { email: 'cashier@mkstore.com' },
    update: {
      password: passwordHash,
      firstName: 'Kwame',
      lastName: 'Boateng',
      role: Role.CASHIER,
      isActive: true,
    },
    create: {
      email: 'cashier@mkstore.com',
      password: passwordHash,
      firstName: 'Kwame',
      lastName: 'Boateng',
      role: Role.CASHIER,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@mkstore.com' },
    update: {
      password: passwordHash,
      firstName: 'Chris',
      lastName: 'Customer',
      role: Role.CUSTOMER,
      isActive: true,
    },
    create: {
      email: 'customer@mkstore.com',
      password: passwordHash,
      firstName: 'Chris',
      lastName: 'Customer',
      role: Role.CUSTOMER,
    },
  });

  await prisma.paymentAttempt.deleteMany();
  await prisma.orderEvent.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.productCategory.deleteMany();

  const categoryRecords = await Promise.all(
    [
      { name: 'Casual', description: 'Everyday wear' },
      { name: 'Formal', description: 'Tailored and occasion wear' },
      { name: 'Accessories', description: 'Bags, shoes and extras' },
    ].map((c) =>
      prisma.productCategory.create({
        data: { name: c.name, description: c.description, isActive: true },
      }),
    ),
  );
  const categoryByName = Object.fromEntries(categoryRecords.map((c) => [c.name, c]));

  const created = [];
  for (const item of catalog) {
    const product = await prisma.product.create({
      data: {
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        isActive: true,
        categoryId: categoryByName[item.category].id,
        variants: {
          create: item.variants.map((v) => ({
            color: v.color,
            size: v.size,
            sku: v.sku,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            stock: v.stock,
            imageUrl: v.imageUrl,
            isActive: true,
          })),
        },
      },
      include: { variants: true },
    });
    created.push(product);
  }

  const tee = created[0];
  const hoodie = created[1];
  const denim = created[2];
  const linen = created[3];
  const coat = created[4];

  const teeVariant = tee.variants.find((v) => v.color === 'Black' && v.size === 'M')!;
  const hoodieVariant = hoodie.variants.find(
    (v) => v.color === 'Sand' && v.size === 'M',
  )!;

  const cart = await prisma.cart.create({
    data: {
      userId: customer.id,
      items: {
        create: [
          { variantId: teeVariant.id, quantity: 2 },
          { variantId: hoodieVariant.id, quantity: 1 },
        ],
      },
    },
    include: { items: true },
  });

  const denimVariant = denim.variants.find((v) => v.size === '32' && v.color === 'Indigo')!;
  const linenVariant = linen.variants.find((v) => v.color === 'Sky' && v.size === 'M')!;
  const coatVariant = coat.variants.find((v) => v.color === 'Camel' && v.size === 'M')!;

  await prisma.productVariant.update({
    where: { id: denimVariant.id },
    data: { stock: { decrement: 1 } },
  });
  await prisma.productVariant.update({
    where: { id: linenVariant.id },
    data: { stock: { decrement: 1 } },
  });
  await prisma.productVariant.update({
    where: { id: coatVariant.id },
    data: { stock: { decrement: 1 } },
  });

  await prisma.order.create({
    data: {
      userId: customer.id,
      status: OrderStatus.CONFIRMED,
      paymentStatus: PaymentStatus.UNPAID,
      stockHeld: true,
      totalAmount: denimVariant.price.plus(linenVariant.price),
      shippingName: 'Chris Customer',
      shippingAddress: '12 Independence Ave',
      shippingCity: 'Accra',
      shippingPhone: '+233201234567',
      items: {
        create: [
          {
            productId: denim.id,
            variantId: denimVariant.id,
            quantity: 1,
            unitPrice: denimVariant.price,
            color: denimVariant.color,
            size: denimVariant.size,
          },
          {
            productId: linen.id,
            variantId: linenVariant.id,
            quantity: 1,
            unitPrice: linenVariant.price,
            color: linenVariant.color,
            size: linenVariant.size,
          },
        ],
      },
      events: {
        create: [
          {
            type: OrderEventType.STATUS_CHANGE,
            toStatus: OrderStatus.PENDING,
            note: 'Order created. Payment has not been collected.',
            actorUserId: customer.id,
          },
          {
            type: OrderEventType.STATUS_CHANGE,
            fromStatus: OrderStatus.PENDING,
            toStatus: OrderStatus.CONFIRMED,
            note: 'Staff confirmed the order.',
            actorUserId: manager.id,
          },
        ],
      },
    },
  });

  await prisma.order.create({
    data: {
      userId: customer.id,
      status: OrderStatus.DELIVERED,
      paymentStatus: PaymentStatus.PAID,
      stockHeld: true,
      totalAmount: coatVariant.price,
      shippingName: 'Chris Customer',
      shippingAddress: '12 Independence Ave',
      shippingCity: 'Accra',
      shippingPhone: '+233201234567',
      items: {
        create: [
          {
            productId: coat.id,
            variantId: coatVariant.id,
            quantity: 1,
            unitPrice: coatVariant.price,
            color: coatVariant.color,
            size: coatVariant.size,
          },
        ],
      },
      events: {
        create: [
          {
            type: OrderEventType.STATUS_CHANGE,
            toStatus: OrderStatus.PENDING,
            actorUserId: customer.id,
          },
          {
            type: OrderEventType.STATUS_CHANGE,
            fromStatus: OrderStatus.PENDING,
            toStatus: OrderStatus.DELIVERED,
            note: 'Delivered. Payment recorded as paid for demo.',
            actorUserId: manager.id,
          },
        ],
      },
    },
  });

  const variantCount = created.reduce((n, p) => n + p.variants.length, 0);

  console.log('Seed complete');
  console.log('────────────────────────────');
  console.log(`Admin     ${admin.email} / ${SEED_PASSWORD}`);
  console.log(`Manager   ${manager.email} / ${SEED_PASSWORD}`);
  console.log(`Cashier   ${cashier.email} / ${SEED_PASSWORD}`);
  console.log(`Customer  ${customer.email} / ${SEED_PASSWORD}`);
  console.log(`Products  ${created.length} (${variantCount} variants)`);
  console.log(`Cart      ${cart.items.length} line(s) for customer`);
  console.log('Orders    2 for customer');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
