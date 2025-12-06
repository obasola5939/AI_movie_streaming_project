import React, { useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import axios from 'axios';
import { motion } from 'framer-motion';

const stripePromise = loadStripe(process.env.REACT_APP_STRIPE_PUBLIC_KEY);

const CheckoutForm = ({ plan, onSuccess, onCancel }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    if (!stripe || !elements) {
      return;
    }

    try {
      const { data } = await axios.post('/api/payments/create-subscription', {
        priceId: plan.id
      });

      const result = await stripe.confirmCardPayment(data.clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement),
          billing_details: {
            name: data.user.name,
            email: data.user.email
          }
        }
      });

      if (result.error) {
        setError(result.error.message);
      } else {
        if (result.paymentIntent.status === 'succeeded') {
          onSuccess();
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Payment failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.form 
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="payment-form"
    >
      <div className="payment-plan-info">
        <h3>{plan.nickname}</h3>
        <div className="payment-amount">
          ${plan.amount}<span>/{plan.interval}</span>
        </div>
        <p className="payment-description">
          7-day free trial • Cancel anytime
        </p>
      </div>

      <div className="card-element-container">
        <CardElement
          options={{
            style: {
              base: {
                fontSize: '16px',
                color: '#fff',
                '::placeholder': {
                  color: '#aab7c4',
                },
              },
              invalid: {
                color: '#dc3545',
              },
            },
          }}
        />
      </div>

      {error && (
        <div className="payment-error">
          <i className="fas fa-exclamation-circle"></i> {error}
        </div>
      )}

      <div className="payment-buttons">
        <button
          type="button"
          onClick={onCancel}
          className="payment-cancel-btn"
          disabled={loading}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!stripe || loading}
          className="payment-submit-btn"
        >
          {loading ? (
            <>
              <i className="fas fa-spinner fa-spin"></i> Processing...
            </>
          ) : (
            `Subscribe for $${plan.amount}/${plan.interval}`
          )}
        </button>
      </div>

      <div className="payment-security">
        <i className="fas fa-lock"></i>
        <span>Secure payment powered by Stripe</span>
      </div>
    </motion.form>
  );
};

const PaymentCheckout = ({ plan, onSuccess, onCancel }) => {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutForm 
        plan={plan} 
        onSuccess={onSuccess} 
        onCancel={onCancel}
      />
    </Elements>
  );
};

export default PaymentCheckout;