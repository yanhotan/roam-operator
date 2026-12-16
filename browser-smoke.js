// Optional real-browser coverage using a local Edge or Chrome installation.
import assert from 'node:assert/strict'
export async function browserSmoke(url,token){
  const {chromium}=await import('playwright-core')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
  try {
    const page=await browser.newPage({viewport:{width:1366,height:880}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(8000)
    const click=async (name)=>{
      await page.locator('body:not(.waiting)').waitFor()
      await page.getByRole('button',{name,exact:true}).first().click()
    }
    const heading=async name=>page.getByRole('heading',{name}).first().waitFor()
    await page.goto(url+'#'+token)
    await heading('Plan catalogue')
    await click('View →')
    await click('+ Add')
    await click('Close ×')
    await click('Cart · 1')
    await page.getByLabel('Quantity 1').fill('2')
    await page.getByLabel('Channel order reference').fill('browser-test')
    await click('Place order')
    await heading('Order browser-test')
    await click('Simulate issue')
    await click('View LPA')
    await page.getByText(/^LPA:/).waitFor()
    await click('Back to order')
    await click('Refund')
    await click('Confirm refund')
    await click('Record credit')
    await page.getByLabel('Provider credit (USD)').fill('0')
    await click('Confirm credit')
    await click('Simulate failure')
    await page.getByText('FAILED',{exact:true}).waitFor()
    assert.equal(await page.getByRole('button',{name:'View LPA'}).count(),0)
    await click('Close ×')
    await page.setViewportSize({width:390,height:844})
    await click('Reports')
    await heading('Profit report')
    await page.getByText('browser-test',{exact:true}).waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await click('Sign out')
    await heading('Operations sign in')
    assert.deepEqual(errors,[])
    console.log('Browser checkout, refund, mobile report and sign-out passed')
  } finally {await browser.close()}
}
