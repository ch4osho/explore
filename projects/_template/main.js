const button = document.querySelector('#counter')
const count = document.querySelector('#count')

let clicks = 0

button.addEventListener('click', () => {
  clicks += 1
  count.textContent = String(clicks)
})
