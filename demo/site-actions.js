// The shop's actions, for its assistant.
import { Shop } from "./shop.js";
const shape = (properties = {}, required = Object.keys(properties)) => ({ type: "object", additionalProperties: false, properties, required });

export function registerActions(actions) {
  const add = (name, effect, description, inputSchema, execute) => actions.register({ name, effect, description, inputSchema, execute });
  add("get_shop_state", "read", "Read the shop's items, prices, stock, class places, basket, discount, total and orders. Changes nothing.", shape(), () => Shop.page.getState());
  add("add_to_basket", "write", "Put an item or class places in the basket. Refuses when there are not enough left.", shape({
    id: { type: "string", enum: Object.keys(Shop.ITEMS), description: "mug, bowl or class." },
    quantity: { type: "integer", minimum: 1, maximum: 20, description: "How many." } }), a => Shop.page.add(a));
  add("apply_discount_code", "write", "Apply a discount code the visitor gives. Refuses a code that is not valid.", shape({ code: { type: "string", minLength: 1, maxLength: 30, description: "The code." } }), a => Shop.page.applyCode(a));
  add("place_order", "irreversible", "Order everything in the basket. The visitor confirms it first. Refuses an empty basket.", shape(), () => Shop.page.placeOrder());
}
