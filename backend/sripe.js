const Stripe = require('stripe');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

class StripeService {
  async createCustomer(userId, email, name) {
    try {
      const customer = await stripe.customers.create({
        email,
        name,
        metadata: { userId }
      });
      return customer;
    } catch (error) {
      throw new Error(`Failed to create customer: ${error.message}`);
    }
  }

  async createSubscription(customerId, priceId) {
    try {
      const subscription = await stripe.subscriptions.create({
        customer: customerId,
        items: [{ price: priceId }],
        payment_behavior: 'default_incomplete',
        expand: ['latest_invoice.payment_intent']
      });

      return {
        subscriptionId: subscription.id,
        clientSecret: subscription.latest_invoice.payment_intent.client_secret,
        status: subscription.status
      };
    } catch (error) {
      throw new Error(`Failed to create subscription: ${error.message}`);
    }
  }

  async createCheckoutSession(customerId, priceId, successUrl, cancelUrl) {
    try {
      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ['card'],
        line_items: [{
          price: priceId,
          quantity: 1,
        }],
        mode: 'subscription',
        success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: cancelUrl,
        subscription_data: {
          trial_period_days: 7
        }
      });

      return session;
    } catch (error) {
      throw new Error(`Failed to create checkout session: ${error.message}`);
    }
  }

  async handleWebhook(payload, signature) {
    const event = stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );

    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
        await this.handleSubscriptionChange(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await this.handleSubscriptionCancellation(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await this.handlePaymentSuccess(event.data.object);
        break;
      case 'invoice.payment_failed':
        await this.handlePaymentFailure(event.data.object);
        break;
    }

    return event;
  }

  async handleSubscriptionChange(subscription) {
    const User = require('../models/User');
    const customer = await stripe.customers.retrieve(subscription.customer);
    const userId = customer.metadata.userId;
    
    await User.findByIdAndUpdate(userId, {
      isPremium: subscription.status === 'active',
      premiumExpires: new Date(subscription.current_period_end * 1000),
      stripeCustomerId: customer.id,
      stripeSubscriptionId: subscription.id
    });
  }

  async handleSubscriptionCancellation(subscription) {
    const User = require('../models/User');
    const customer = await stripe.customers.retrieve(subscription.customer);
    const userId = customer.metadata.userId;
    
    await User.findByIdAndUpdate(userId, {
      isPremium: false,
      stripeSubscriptionId: null
    });
  }

  async handlePaymentSuccess(invoice) {
    // Send email receipt
    const emailService = require('./email');
    const customer = await stripe.customers.retrieve(invoice.customer);
    
    await emailService.sendReceipt({
      email: customer.email,
      amount: invoice.amount_paid / 100,
      invoiceUrl: invoice.hosted_invoice_url,
      invoiceId: invoice.id
    });
  }

  async getSubscriptionPlans() {
    const prices = await stripe.prices.list({
      active: true,
      expand: ['data.product']
    });

    return prices.data.map(price => ({
      id: price.id,
      nickname: price.nickname,
      amount: price.unit_amount / 100,
      currency: price.currency,
      interval: price.recurring.interval,
      product: price.product
    }));
  }
}

module.exports = new StripeService();