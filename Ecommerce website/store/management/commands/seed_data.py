import random
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from store.models import Category, Product, Review

class Command(BaseCommand):
    help = 'Seeds the database with initial categories and products'

    def handle(self, *args, **kwargs):
        self.stdout.write('Seeding data...')

        # 1. Users
        admin, _ = User.objects.get_or_create(username='admin', is_staff=True, is_superuser=True)
        admin.set_password('admin123')
        admin.save()

        demo, _ = User.objects.get_or_create(username='demo')
        demo.set_password('demo1234')
        demo.save()

        # 2. Categories
        categories_data = [
            {'name': 'Electronics', 'slug': 'electronics', 'description': 'The latest high-end gadgets and workspace essentials.'},
            {'name': 'Clothing', 'slug': 'clothing', 'description': 'Fine fabrics and curated styles for the modern individual.'},
            {'name': 'Beauty', 'slug': 'beauty', 'description': 'Exceptional skincare and fragrances from around the globe.'},
            {'name': 'Travel', 'slug': 'travel', 'description': 'Premium luggage and accessories for the global explorer.'},
            {'name': 'Home', 'slug': 'home', 'description': 'Atmospheric elements for your private sanctuary.'},
        ]

        categories = []
        for cat in categories_data:
            c, created = Category.objects.get_or_create(slug=cat['slug'], defaults=cat)
            categories.append(c)

        # 3. Products
        products_data = [
            {
                'name': 'Eclipse Headphones',
                'category': 'Electronics',
                'price': 450.00,
                'compare_price': 520.00,
                'is_featured': True,
                'image_url': 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=1000',
                'description': 'Studio-grade acoustics meets minimalist design. Active noise cancellation and 40-hour battery life.'
            },
            {
                'name': 'Onyx Mechanical Keyboard',
                'category': 'Electronics',
                'price': 220.00,
                'is_featured': True,
                'image_url': 'https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?q=80&w=1000',
                'description': 'Machined aluminum chassis with bespoke brown switches for the ultimate tactile experience.'
            },
            {
                'name': 'Silk Cashmere Sweater',
                'category': 'Clothing',
                'price': 380.00,
                'image_url': 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?q=80&w=1000',
                'description': 'Ethically sourced Mongolian cashmere blended with Mulberry silk. Available in Sand and Charcoal.'
            },
            {
                'name': 'Amber & Cedar Parfum',
                'category': 'Beauty',
                'price': 185.00,
                'is_featured': True,
                'image_url': 'https://images.unsplash.com/photo-1541643600914-78b084683601?q=80&w=1000',
                'description': 'A deep, resinous scent with notes of Himalayan cedarwood and smoked amber.'
            },
            {
                'name': 'Heritage Carry-On',
                'category': 'Travel',
                'price': 650.00,
                'compare_price': 750.00,
                'image_url': 'https://images.unsplash.com/photo-1553531384-397c80973a0b?q=80&w=1000',
                'description': 'Aerospace-grade polycarbonate shell with full-grain leather trim. Silent-glide wheels.'
            },
            {
                'name': 'Zenith Smart Watch',
                'category': 'Electronics',
                'price': 890.00,
                'image_url': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000',
                'description': 'Titanium casing with sapphire glass. Bio-metric sensors for advanced wellness tracking.'
            },
            {
                'name': 'Murano Glass Vase',
                'category': 'Home',
                'price': 320.00,
                'image_url': 'https://images.unsplash.com/photo-1581783898377-1c85bf937427?q=80&w=1000',
                'description': 'Hand-blown on the island of Murano. Each piece is unique in its swirl of deep cobalt.'
            },
            {
                'name': 'Linen Bedding Set',
                'category': 'Home',
                'price': 290.00,
                'image_url': 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?q=80&w=1000',
                'description': '100% Belgian flax linen. Pre-washed for exceptional softness. Breathable luxury.'
            }
        ]

        for p_data in products_data:
            cat_name = p_data.pop('category')
            category = Category.objects.get(name=cat_name)
            p, created = Product.objects.get_or_create(
                slug=random.choice(['','-a','-b'])+slugify(p_data['name']), # avoid exact duplicate slugs if re-running
                defaults={**p_data, 'category': category, 'stock': random.randint(5, 50)}
            )
            # Add a sample review
            if created:
                Review.objects.get_or_create(
                    product=p,
                    user=demo,
                    defaults={
                        'rating': random.randint(4, 5),
                        'title': 'Exceptional Quality',
                        'body': 'Truly worth the investment. The attention to detail is remarkable.'
                    }
                )

        self.stdout.write(self.style.SUCCESS('Database seeded successfully!'))

def slugify(text):
    import re
    text = text.lower()
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-')
