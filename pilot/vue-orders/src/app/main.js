import { h, render } from 'vue';
import OrdersTree from '../widgets/orders-tree/index.js';

// The legacy page owns the surrounding filters, navigation, and totals.
window.otVueOrdersPilot = (host, tree) => {
  host.querySelector(':scope > .ot-unified-totals')?.remove();
  render(h(OrdersTree, { tree }), host);
};
